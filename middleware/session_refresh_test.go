package middleware

import (
	"errors"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-contrib/sessions"
	"github.com/gin-contrib/sessions/cookie"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestCookieSessionRefresh(t *testing.T) {
	original := getSessionUser
	t.Cleanup(func() { getSessionUser = original })
	now := common.GetTimestamp()
	for _, tc := range []struct {
		name      string
		last      int64
		lookupErr error
		banned    bool
		code      int
	}{
		{name: "legacy", code: 204},
		{name: "due", last: now - common.SessionRefreshInterval, code: 204},
		{name: "recent", last: now, code: 204},
		{name: "disabled", banned: true, code: 200},
		{name: "deleted", lookupErr: gorm.ErrRecordNotFound, code: 401},
		{name: "temporary failure", lookupErr: errors.New("database unavailable"), code: 204},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			getSessionUser = func(id int, all bool) (*model.User, error) {
				calls++
				assert.Equal(t, 7, id)
				assert.False(t, all)
				if tc.lookupErr != nil {
					return nil, tc.lookupErr
				}
				user := &model.User{Id: 7, Username: "updated", Role: common.RoleAdminUser, Group: "team", Status: common.UserStatusEnabled}
				if tc.banned {
					user.Status = common.UserStatusDisabled
				}
				return user, nil
			}
			store := cookie.NewStore([]byte("session-refresh-test"))
			store.Options(sessions.Options{Path: "/", MaxAge: common.SessionMaxAge})
			store.(interface{ MaxAge(int) }).MaxAge(common.SessionMaxAge)
			seed := httptest.NewRequest("GET", "/", nil)
			sess, err := store.New(seed, "session")
			require.NoError(t, err)
			sess.Values = map[interface{}]interface{}{"id": 7, "username": "old", "role": common.RoleCommonUser, "group": "original", "status": common.UserStatusEnabled}
			if tc.last != 0 {
				sess.Values["last_refreshed_at"] = tc.last
			}
			w := httptest.NewRecorder()
			require.NoError(t, store.Save(seed, w, sess))
			req := httptest.NewRequest("GET", "/", nil)
			req.AddCookie(w.Result().Cookies()[0])
			req.Header.Set("New-Api-User", "7")
			router := gin.New()
			router.Use(sessions.Sessions("session", store))
			unchanged := tc.last == now || tc.code == 204 && tc.lookupErr != nil
			router.GET("/", UserAuth(), func(c *gin.Context) {
				name, role, group := "updated", common.RoleAdminUser, "team"
				if unchanged {
					name, role, group = "old", common.RoleCommonUser, "original"
				}
				assert.Equal(t, name, c.GetString("username"))
				assert.Equal(t, role, c.GetInt("role"))
				assert.Equal(t, group, c.GetString("group"))
				assert.Equal(t, group, c.GetString("user_group"))
				c.Status(204)
			})
			res := httptest.NewRecorder()
			router.ServeHTTP(res, req)
			require.Equal(t, tc.code, res.Code)
			if tc.last == now {
				assert.Zero(t, calls)
			} else {
				assert.Equal(t, 1, calls)
			}
			cookies := res.Result().Cookies()
			if unchanged {
				assert.Empty(t, cookies)
				return
			}
			require.Len(t, cookies, 1)
			next := httptest.NewRequest("GET", "/", nil)
			next.AddCookie(cookies[0])
			saved, err := store.New(next, "session")
			require.NoError(t, err)
			if tc.code != 204 {
				assert.Empty(t, saved.Values)
				assert.Contains(t, res.Body.String(), `"success":false`)
				return
			}
			assert.Equal(t, 34560000, cookies[0].MaxAge)
			assert.Equal(t, "updated", saved.Values["username"])
			assert.Equal(t, common.RoleAdminUser, saved.Values["role"])
			assert.Equal(t, "team", saved.Values["group"])
			require.IsType(t, now, saved.Values["last_refreshed_at"])
			assert.GreaterOrEqual(t, saved.Values["last_refreshed_at"].(int64), now)
		})
	}
}
