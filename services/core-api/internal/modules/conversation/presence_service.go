// Tệp presence_service.go cài đặt dịch vụ quản lý trạng thái hoạt động (Online / Hoạt động gần đây)
// đảm bảo quyền riêng tư: giới hạn ghi CSDL tối đa 1 lần/phút cho mỗi thành viên, áp dụng quy tắc đối ứng
// (tắt chia sẻ thì cũng không xem được trạng thái người khác) và cập nhật nền không làm chậm thao tác gửi tin.
package conversation

import (
	"context"
	"fmt"
)

// RecordPresence ghi nhận nhịp hoạt động khi người dùng đang mở trang Tin nhắn (tối đa ghi CSDL 1 lần/phút).
func (service *Service) RecordPresence(
	ctx context.Context,
	access AccessContext,
) (PresenceState, error) {
	if service == nil {
		return PresenceState{}, fmt.Errorf("record presence: service is unavailable")
	}
	if !validAccess(access) {
		return PresenceState{}, ErrAccessDenied
	}
	if err := service.presenceUpdates.allow(access.TenantID, access.ActorID); err != nil {
		return PresenceState{}, err
	}
	state, err := service.repository.RecordPresence(ctx, access)
	if err != nil {
		return PresenceState{}, err
	}
	_ = service.presenceTouches.allow(access.TenantID, access.ActorID)
	return withHeartbeatCadence(state), nil
}

// UpdatePresence bật hoặc tắt tùy chọn chia sẻ trạng thái hoạt động của chính người dùng.
func (service *Service) UpdatePresence(
	ctx context.Context,
	access AccessContext,
	input PresenceSettingsInput,
) (PresenceState, error) {
	if service == nil {
		return PresenceState{}, fmt.Errorf("update presence: service is unavailable")
	}
	if !validAccess(access) {
		return PresenceState{}, ErrAccessDenied
	}
	if err := service.presenceUpdates.allow(access.TenantID, access.ActorID); err != nil {
		return PresenceState{}, err
	}
	state, err := service.repository.UpdatePresence(ctx, access, input.SharePresence)
	if err != nil {
		return PresenceState{}, err
	}
	return withHeartbeatCadence(state), nil
}

// touchPresence cập nhật hoạt động trong một giao dịch ngắn tách rời ngay sau khi gửi hoặc đọc tin nhắn thành công.
func (service *Service) touchPresence(ctx context.Context, access AccessContext) {
	if service == nil || service.presenceTouches == nil {
		return
	}
	if service.presenceTouches.allow(access.TenantID, access.ActorID) != nil {
		return
	}
	_ = service.repository.TouchPresence(ctx, access)
}

// withHeartbeatCadence đính kèm chu kỳ gửi nhịp chuẩn để trình duyệt tự điều chỉnh bộ đếm.
func withHeartbeatCadence(state PresenceState) PresenceState {
	state.HeartbeatAfterMS = PresenceHeartbeatInterval.Milliseconds()
	return state
}
