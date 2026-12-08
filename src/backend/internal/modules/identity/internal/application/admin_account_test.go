package application

import (
	"context"
	"errors"
	"testing"
	"time"
)

type overviewStore struct {
	fakeStore
	target      Account
	createdAt   time.Time
	targetErr   error
	grants      []PermissionGrant
	latest      OrganizerApplication
	latestErr   error
	lookedUpFor string
}

func (f *overviewStore) AccountCreatedAt(_ context.Context, id string) (Account, time.Time, error) {
	f.lookedUpFor = id
	return f.target, f.createdAt, f.targetErr
}
func (f *overviewStore) ActivePermissions(context.Context, string) ([]PermissionGrant, error) {
	return f.grants, nil
}
func (f *overviewStore) LatestOrganizerApplication(context.Context, string) (OrganizerApplication, error) {
	return f.latest, f.latestErr
}

// Reading another account exposes its email and grants, so only an account
// manager at GLOBAL scope may do it; the check runs before any lookup.
func TestAdminAccountRequiresGlobalAccountManage(t *testing.T) {
	store := &overviewStore{fakeStore: fakeStore{account: Account{ID: "admin", State: AccountActive}, permission: false}}
	service := newTestService(t, store, &fakeHasher{})
	if _, err := service.AdminAccount(context.Background(), "admin", "someone"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("err=%v, want ErrForbidden", err)
	}
	if store.lookedUpFor != "" {
		t.Fatal("the target account was read before the permission check")
	}
	if store.permissionQuery.Permission != PermissionAccountManage || store.permissionQuery.ScopeType != "GLOBAL" {
		t.Fatalf("permission query=%+v", store.permissionQuery)
	}
}

func TestAdminAccountUnknownAccountIsNotFound(t *testing.T) {
	store := &overviewStore{fakeStore: fakeStore{account: Account{ID: "admin", State: AccountActive}, permission: true}, targetErr: ErrNotFound}
	service := newTestService(t, store, &fakeHasher{})
	if _, err := service.AdminAccount(context.Background(), "admin", "missing"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("err=%v, want ErrNotFound", err)
	}
}

func TestAdminAccountWithoutApplicationHasNilApplication(t *testing.T) {
	created := time.Date(2026, 11, 1, 8, 0, 0, 0, time.UTC)
	store := &overviewStore{fakeStore: fakeStore{account: Account{ID: "admin", State: AccountActive}, permission: true}, target: Account{ID: "p1", Email: "p1@example.com", State: AccountActive}, createdAt: created, grants: []PermissionGrant{{Permission: PermissionOrganizerPublish, ScopeType: "OWN"}}, latestErr: ErrNotFound}
	service := newTestService(t, store, &fakeHasher{})
	overview, err := service.AdminAccount(context.Background(), "admin", "p1")
	if err != nil {
		t.Fatal(err)
	}
	if overview.OrganizerApplication != nil || overview.Account.ID != "p1" || !overview.CreatedAt.Equal(created) || len(overview.Permissions) != 1 {
		t.Fatalf("overview=%+v", overview)
	}
	store.latestErr = nil
	store.latest = OrganizerApplication{ID: "app", Status: "APPROVED"}
	overview, err = service.AdminAccount(context.Background(), "admin", "p1")
	if err != nil || overview.OrganizerApplication == nil || overview.OrganizerApplication.ID != "app" {
		t.Fatalf("overview=%+v err=%v", overview, err)
	}
}
