/* eslint-disable react-refresh/only-export-components -- This context module intentionally exports its hook and language contract. */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

export const supportedLanguages = ["vi", "en"] as const;
export type Language = (typeof supportedLanguages)[number];

const messages = {
  vi: {
    "privateAlpha.loading": "Đang tải đăng ký Private Alpha",
    "privateAlpha.forbiddenTitle": "Không thể xem đăng ký Private Alpha",
    "privateAlpha.forbiddenDescription":
      "Bạn không có quyền xem trạng thái đăng ký Private Alpha của workspace này.",
    "privateAlpha.errorTitle": "Không thể tải đăng ký Private Alpha",
    "privateAlpha.errorDescription":
      "Không thể tải trạng thái đăng ký. Hãy kiểm tra kết nối và thử lại.",
    "privateAlpha.enrollSuccess": "Workspace đã tham gia Private Alpha.",
    "privateAlpha.withdrawSuccess": "Workspace đã rút khỏi Private Alpha.",
    "privateAlpha.kicker": "Thử nghiệm có kiểm soát",
    "privateAlpha.title": "Private Alpha bảng trắng",
    "privateAlpha.description":
      "Quản lý việc tham gia thử nghiệm bảng trắng cho workspace này.",
    "privateAlpha.statusActive": "Đang tham gia",
    "privateAlpha.statusWithdrawn": "Đã rút",
    "privateAlpha.statusNotEnrolled": "Chưa tham gia",
    "privateAlpha.noticeTitle": "Điều kiện Private Alpha",
    "privateAlpha.noticeDescription":
      "Trước khi tham gia, hãy xác nhận workspace chấp nhận các giới hạn vận hành sau.",
    "privateAlpha.limitSingleInstance":
      "Một Render Free instance, không HA hoặc multi-region.",
    "privateAlpha.limitColdStart":
      "Có thể cold-start, gián đoạn ngắn; vượt quota thì bảng trắng bị force-off.",
    "privateAlpha.limitSynthetic":
      "Chỉ dùng dữ liệu synthetic hoặc dữ liệu phù hợp private alpha; không nhập dữ liệu học viên nhạy cảm.",
    "privateAlpha.limitAccessibility":
      "Dùng bàn phím/NVDA và “Đọc bảng trắng dưới dạng văn bản” khi cần nội dung ngữ nghĩa.",
    "privateAlpha.support": "Mở hỗ trợ Private Alpha",
    "privateAlpha.acceptedAt": "Tham gia lúc:",
    "privateAlpha.withdrawnAt": "Rút khỏi lúc:",
    "privateAlpha.acceptanceLabel":
      "Tôi đã đọc và chấp nhận điều kiện Private Alpha.",
    "privateAlpha.acceptanceDescription":
      "Xác nhận giới hạn miễn phí, khả năng gián đoạn, dữ liệu synthetic và kế hoạch force-off.",
    "privateAlpha.conflict":
      "Trạng thái đã thay đổi ở nơi khác. Hãy tải lại trước khi thử lại.",
    "privateAlpha.updateForbidden":
      "Bạn không có quyền thay đổi đăng ký Private Alpha.",
    "privateAlpha.updateError":
      "Không thể cập nhật đăng ký Private Alpha. Hãy thử lại.",
    "privateAlpha.reload": "Tải lại",
    "privateAlpha.saving": "Đang lưu…",
    "privateAlpha.withdraw": "Rút khỏi Private Alpha",
    "privateAlpha.enroll": "Tham gia Private Alpha",
    "whiteboard.openTool": "Mở bảng trắng",
    "whiteboard.title": "Bảng trắng lớp học",
    "whiteboard.loading": "Đang kiểm tra quyền truy cập bảng trắng…",
    "whiteboard.empty": "Lớp học chưa có bảng trắng.",
    "whiteboard.prepare": "Chuẩn bị bảng trắng",
    "whiteboard.preparing": "Đang chuẩn bị…",
    "whiteboard.retry": "Thử lại",
    "whiteboard.error": "Chưa thể tải bảng trắng. Hãy thử lại.",
    "whiteboard.featureOff": "Bảng trắng hiện đang tắt cho môi trường này.",
    "whiteboard.forbidden": "Bạn không có quyền truy cập bảng trắng này.",
    "whiteboard.mutationError":
      "Không thể cập nhật bảng trắng. Hãy tải lại trạng thái rồi thử lại.",
    "whiteboard.open": "Mở và trình bày",
    "whiteboard.suspend": "Tạm dừng",
    "whiteboard.resume": "Tiếp tục",
    "whiteboard.close": "Kết thúc bảng trắng",
    "whiteboard.moreActions": "Tùy chọn bảng trắng",
    "whiteboard.engineLoading": "Đang tải công cụ vẽ…",
    "whiteboard.engineError": "Không thể kết nối công cụ vẽ.",
    "whiteboard.readOnly": "Chỉ xem",
    "whiteboard.canvasLabel": "Bề mặt bảng trắng tương tác",
    "whiteboard.readSemantic": "Đọc bảng trắng dạng văn bản",
    "whiteboard.menu": "Menu bảng trắng",
    "whiteboard.footerControls": "Điều khiển bảng trắng",
    "whiteboard.paper.trigger": "Giấy: {mode}",
    "whiteboard.paper.readOnly": "Giấy: {mode}",
    "whiteboard.paper.dialogLabel": "Chọn chế độ giấy",
    "whiteboard.paper.title": "Chế độ giấy",
    "whiteboard.paper.toneLabel": "Màu nền giấy",
    "whiteboard.paper.light": "Nền sáng",
    "whiteboard.paper.dark": "Nền tối",
    "whiteboard.paper.fixedHint":
      "Bản thiết kế và Bảng phấn luôn giữ màu nền đặc trưng.",
    "whiteboard.paper.modesLabel": "Loại giấy",
    "whiteboard.paper.mode.plain": "Bảng trắng (Trơn)",
    "whiteboard.paper.mode.lined": "Kẻ ngang",
    "whiteboard.paper.mode.grid": "Ô ly vuông",
    "whiteboard.paper.mode.notebook": "Vở học sinh",
    "whiteboard.paper.mode.dots": "Chấm bi",
    "whiteboard.paper.mode.music": "Khuông nhạc",
    "whiteboard.paper.mode.canvas": "Giấy vẽ (Canvas)",
    "whiteboard.paper.mode.blueprint": "Bản thiết kế",
    "whiteboard.paper.mode.blackboard": "Bảng phấn",
    "whiteboard.semanticTitle": "Nội dung bảng trắng dạng văn bản",
    "whiteboard.semanticDescription":
      "Canvas là bề mặt trực quan. Danh sách có cấu trúc này là phương án đọc thay thế từ cùng dữ liệu bảng trắng.",
    "whiteboard.semanticPage": "Trang",
    "whiteboard.semanticElements": "phần tử",
    "whiteboard.semanticNavigation": "Điều hướng nội dung bảng trắng",
    "whiteboard.semanticPrevious": "Trang trước",
    "whiteboard.semanticNext": "Trang sau",
    "whiteboard.focusCanvas": "Chuyển tiêu điểm tới bảng vẽ",
    "whiteboard.semanticEmpty": "Bảng trắng chưa có nội dung.",
    "whiteboard.semanticClose": "Đóng bản văn bản",
    "whiteboard.trialInfo": "Thông tin phiên bản",
    "whiteboard.untitledElement": "phần tử không có nhãn",
    "whiteboard.status.created": "Đã chuẩn bị",
    "whiteboard.status.open": "Đang trình bày",
    "whiteboard.status.suspended": "Đã tạm dừng",
    "whiteboard.status.closed": "Đã kết thúc",
    "whiteboard.state.created": "Bảng trắng đã sẵn sàng để giáo viên mở.",
    "whiteboard.state.open": "Bảng trắng đang mở.",
    "whiteboard.state.suspended": "Bảng trắng đang tạm dừng.",
    "whiteboard.state.closed": "Bảng trắng đã kết thúc.",
    "whiteboard.connection.connecting": "Đang kết nối bảng trắng…",
    "whiteboard.connection.connected": "Bảng trắng đã kết nối.",
    "whiteboard.connection.reconnecting": "Đang khôi phục kết nối bảng trắng…",
    "whiteboard.connection.failed": "Kết nối bảng trắng đã thất bại.",
    "whiteboard.privateAlpha.badge": "Private Alpha",
    "whiteboard.privateAlpha.title": "Hướng dẫn thử nghiệm bảng trắng",
    "whiteboard.privateAlpha.summary":
      "Bảng trắng đang trong giai đoạn thử nghiệm nội bộ. Hãy lưu hoặc xuất nội dung quan trọng trước khi kết thúc buổi học.",
    "whiteboard.privateAlpha.limits":
      "Giới hạn: 2 tài liệu, 10 kết nối đồng thời, 64 MiB mỗi tài liệu và 600 thao tác/phút.",
    "whiteboard.privateAlpha.runtimeLimits":
      "Render Free có thể cold-start, gián đoạn ngắn và không có HA.",
    "whiteboard.privateAlpha.accessibility":
      "Dùng Tab và phím tắt để thao tác; chọn “Đọc bảng trắng dưới dạng văn bản” để xem nội dung ngữ nghĩa.",
    "whiteboard.privateAlpha.dataCaution":
      "Chỉ dùng dữ liệu synthetic hoặc dữ liệu phù hợp private alpha; không nhập thông tin nhạy cảm của học viên.",
    "whiteboard.privateAlpha.teacherQuickStart": "Quick-start cho giáo viên",
    "whiteboard.privateAlpha.teacherStepPrepare":
      "Chuẩn bị bảng, mở bảng và xác nhận đúng quyền chỉnh sửa hoặc chỉ xem.",
    "whiteboard.privateAlpha.teacherStepPresent":
      "Giảng dạy, theo dõi trạng thái kết nối và tạm dừng bảng trước khi có gián đoạn dự kiến.",
    "whiteboard.privateAlpha.teacherStepFinish":
      "Xuất hoặc chụp snapshot nội dung cần giữ, rồi đóng bảng khi kết thúc buổi học.",
    "whiteboard.privateAlpha.support": "Mở hỗ trợ Private Alpha",
    "whiteboard.privateAlpha.supportAria":
      "Mở trang hỗ trợ và báo sự cố bảng trắng Private Alpha",
    "calendar.participation.title": "Người tham dự",
    "calendar.participation.description":
      "Phản hồi tham dự cho buổi học này. Thông tin liên lạc và gửi thư không hiển thị ở đây.",
    "calendar.participation.loading": "Đang tải người tham dự...",
    "calendar.participation.loadError":
      "Chưa thể tải thông tin tham dự. Hãy thử lại.",
    "calendar.participation.concealed":
      "Thông tin tham dự không khả dụng cho phiên hiện tại.",
    "calendar.participation.count": "{count} người tham dự nội bộ",
    "calendar.participation.empty": "Chưa có người tham dự nội bộ.",
    "calendar.participation.listLabel": "Danh sách người tham dự nội bộ",
    "calendar.participation.you": "Bạn",
    "calendar.participation.internalUser": "Người dùng …{id}",
    "calendar.participation.notInvited":
      "Bạn không có yêu cầu phản hồi cho buổi học này.",
    "calendar.participation.yourResponse": "Phản hồi của bạn",
    "calendar.participation.responseRequested":
      "Người tổ chức đang chờ phản hồi của bạn.",
    "calendar.participation.responseNotRequested":
      "Buổi học này không yêu cầu phản hồi.",
    "calendar.participation.responseChoices": "Chọn phản hồi tham dự",
    "calendar.participation.rsvp.needsAction": "Chưa phản hồi",
    "calendar.participation.rsvp.accepted": "Tham gia",
    "calendar.participation.rsvp.tentative": "Có thể tham gia",
    "calendar.participation.rsvp.declined": "Không tham gia",
    "calendar.participation.role.required": "Bắt buộc",
    "calendar.participation.role.optional": "Tùy chọn",
    "calendar.participation.businessRole.organizer": "Người tổ chức",
    "calendar.participation.businessRole.teacher": "Giảng viên",
    "calendar.participation.businessRole.coTeacher": "Đồng giảng viên",
    "calendar.participation.businessRole.teachingAssistant": "Trợ giảng",
    "calendar.participation.businessRole.student": "Học viên",
    "calendar.participation.saved": "Đã lưu phản hồi.",
    "calendar.participation.conflict":
      "Lời mời đã thay đổi ở nơi khác. Hãy tải lại trước khi phản hồi.",
    "calendar.participation.saveError": "Chưa thể lưu phản hồi. Hãy thử lại.",
    "calendar.participation.reload": "Tải lại lời mời",
    "calendar.audienceEditor.title": "Quản lý người tham dự",
    "calendar.audienceEditor.description":
      "Chọn thành viên đang hoạt động trong lớp. Địa chỉ email và người nhận bên ngoài không được thêm tại đây.",
    "calendar.audienceEditor.selectedCount": "Đã chọn {count}",
    "calendar.audienceEditor.searchForm": "Tìm thành viên lớp",
    "calendar.audienceEditor.searchLabel": "Tìm thành viên",
    "calendar.audienceEditor.searchPlaceholder": "Tìm theo tên",
    "calendar.audienceEditor.searchAction": "Tìm",
    "calendar.audienceEditor.requestResponses": "Yêu cầu phản hồi tham dự",
    "calendar.audienceEditor.requestResponsesHint":
      "Người tham dự có thể chọn tham gia, có thể tham gia hoặc không tham gia.",
    "calendar.audienceEditor.limit":
      "Một buổi học có tối đa {count} người tham dự.",
    "calendar.audienceEditor.loading": "Đang tải danh sách lớp...",
    "calendar.audienceEditor.loadError":
      "Chưa thể tải danh sách lớp. Hãy thử lại.",
    "calendar.audienceEditor.accessChanged":
      "Quyền xem hoặc quản lý danh sách lớp của bạn đã thay đổi.",
    "calendar.audienceEditor.empty":
      "Không có thành viên đang hoạt động phù hợp.",
    "calendar.audienceEditor.rosterLabel": "Thành viên lớp có thể được mời",
    "calendar.audienceEditor.roleChoices": "Mức độ tham dự của {name}",
    "calendar.audienceEditor.loadMore": "Tải thêm thành viên",
    "calendar.audienceEditor.loadingMore": "Đang tải thêm...",
    "calendar.audienceEditor.save": "Lưu người tham dự",
    "calendar.audienceEditor.saving": "Đang lưu...",
    "calendar.audienceEditor.saved": "Đã cập nhật người tham dự.",
    "calendar.audienceEditor.conflict":
      "Danh sách người tham dự đã thay đổi ở nơi khác. Hãy tải lại trước khi lưu.",
    "calendar.audienceEditor.saveError":
      "Chưa thể lưu danh sách người tham dự. Hãy thử lại.",
    "calendar.audienceEditor.reload": "Tải lại danh sách",
    "calendar.audienceEditor.externalTitle": "Khách bên ngoài",
    "calendar.audienceEditor.externalDescription":
      "Thêm người không có tài khoản TutorHub. Họ chỉ nhận được thông tin tối thiểu và đường dẫn phản hồi riêng.",
    "calendar.audienceEditor.externalForm": "Thêm khách bên ngoài",
    "calendar.audienceEditor.externalName": "Tên hiển thị",
    "calendar.audienceEditor.externalEmail": "Email",
    "calendar.audienceEditor.externalRole": "Mức độ tham dự",
    "calendar.audienceEditor.externalAdd": "Thêm khách",
    "calendar.audienceEditor.externalDuplicate":
      "Email này đã có trong danh sách khách.",
    "calendar.audienceEditor.externalInvalid":
      "Nhập tên hiển thị và địa chỉ email hợp lệ.",
    "calendar.audienceEditor.externalEmpty": "Chưa có khách bên ngoài.",
    "calendar.audienceEditor.externalList": "Danh sách khách bên ngoài",
    "calendar.audienceEditor.externalRemove": "Xóa {name}",
    "calendar.audienceEditor.remove": "Xóa",
    "calendar.externalRSVP.kicker": "Lời mời lịch TutorHub",
    "calendar.externalRSVP.title": "Phản hồi lời mời",
    "calendar.externalRSVP.loading": "Đang tải lời mời...",
    "calendar.externalRSVP.unavailableTitle": "Lời mời không khả dụng",
    "calendar.externalRSVP.unavailableDescription":
      "Liên kết có thể đã hết hạn, bị thu hồi hoặc đã được thay thế. Hãy yêu cầu người tổ chức gửi lại lời mời.",
    "calendar.externalRSVP.loadErrorTitle": "Chưa thể tải lời mời",
    "calendar.externalRSVP.loadErrorDescription":
      "Kiểm tra kết nối rồi thử lại. TutorHub không hiển thị chi tiết lỗi nhạy cảm tại đây.",
    "calendar.externalRSVP.eventLabel": "Sự kiện",
    "calendar.externalRSVP.timeLabel": "Thời gian",
    "calendar.externalRSVP.timezoneLabel": "Múi giờ sự kiện",
    "calendar.externalRSVP.currentLabel": "Phản hồi hiện tại",
    "calendar.externalRSVP.confirmation":
      "Tôi xác nhận đây là phản hồi của mình cho lời mời này.",
    "calendar.externalRSVP.confirmationHint":
      "Chỉ gửi khi bạn đã xem lại sự kiện và lựa chọn bên dưới.",
    "calendar.externalRSVP.choiceLabel": "Chọn phản hồi",
    "calendar.externalRSVP.noteLabel": "Ghi chú (tùy chọn)",
    "calendar.externalRSVP.noteHint": "Tối đa 500 ký tự.",
    "calendar.externalRSVP.submit": "Gửi phản hồi",
    "calendar.externalRSVP.submitting": "Đang gửi...",
    "calendar.externalRSVP.savedTitle": "Đã lưu phản hồi",
    "calendar.externalRSVP.savedDescription":
      "Lựa chọn của bạn đã được cập nhật cho người tổ chức.",
    "calendar.externalRSVP.conflict":
      "Lời mời đã thay đổi. Hãy mở liên kết mới nhất trước khi phản hồi.",
    "calendar.externalRSVP.saveError":
      "Chưa thể lưu phản hồi. Hãy thử lại sau.",
    "calendar.externalRSVP.responseClosed":
      "Người tổ chức không yêu cầu phản hồi cho lời mời này.",
    "availabilityPoll.public.kicker": "Khảo sát thời gian TutorHub",
    "availabilityPoll.public.pageTitle": "Chọn thời gian phù hợp",
    "availabilityPoll.public.loading": "Đang tải khảo sát thời gian...",
    "availabilityPoll.public.unavailableTitle": "Khảo sát không khả dụng",
    "availabilityPoll.public.unavailableDescription":
      "Liên kết có thể đã hết hạn, bị thu hồi hoặc không còn hợp lệ. Hãy yêu cầu người tổ chức gửi liên kết mới.",
    "availabilityPoll.public.loadErrorTitle": "Chưa thể tải khảo sát",
    "availabilityPoll.public.loadErrorDescription":
      "Kiểm tra kết nối rồi thử lại. TutorHub không hiển thị chi tiết lỗi nhạy cảm tại đây.",
    "availabilityPoll.public.descriptionFallback":
      "Chọn mức độ phù hợp của bạn cho từng khung giờ bên dưới.",
    "availabilityPoll.public.deadline": "Hạn phản hồi",
    "availabilityPoll.public.timezone": "Múi giờ",
    "availabilityPoll.public.slotChoices": "Mức độ phù hợp cho {time}",
    "availabilityPoll.public.preferred": "Ưu tiên",
    "availabilityPoll.public.available": "Có thể tham gia",
    "availabilityPoll.public.unavailable": "Không thể tham gia",
    "availabilityPoll.public.responseHint":
      "Trên máy tính, nhấn và kéo để tô nhiều khung giờ. Bạn cũng có thể dùng phím Tab và các phím mũi tên. Chỉ các khung giờ đã chọn mới được gửi.",
    "availabilityPoll.public.summary": "Mức độ phù hợp của nhóm",
    "availabilityPoll.public.aggregate.low": "Ít phù hợp",
    "availabilityPoll.public.aggregate.medium": "Khá phù hợp",
    "availabilityPoll.public.aggregate.high": "Rất phù hợp",
    "availabilityPoll.public.aggregate.withheld":
      "Chưa đủ phản hồi để hiển thị mức tổng hợp.",
    "availabilityPoll.public.noSlotsTitle": "Chưa có khung giờ",
    "availabilityPoll.public.noSlotsDescription":
      "Người tổ chức chưa thêm khung giờ để phản hồi.",
    "availabilityPoll.public.closed":
      "Khảo sát đã đóng và không nhận thêm phản hồi.",
    "availabilityPoll.public.cancelled": "Khảo sát này đã bị hủy.",
    "availabilityPoll.public.finalized":
      "Khảo sát đã kết thúc và người tổ chức đã chọn kết quả.",
    "availabilityPoll.public.submit": "Lưu lựa chọn",
    "availabilityPoll.public.submitting": "Đang lưu...",
    "availabilityPoll.public.selectOne":
      "Chọn ít nhất một khung giờ trước khi lưu.",
    "availabilityPoll.public.saved": "Đã lưu lựa chọn của bạn.",
    "availabilityPoll.public.conflict":
      "Phản hồi hoặc khảo sát đã thay đổi. Hãy tải lại trước khi lưu.",
    "availabilityPoll.public.saveError":
      "Chưa thể lưu lựa chọn. Hãy thử lại sau.",
    "availabilityPoll.public.reload": "Tải lại khảo sát",
    "calendar.schedulingAssistant.title": "Trợ lý xếp lịch",
    "calendar.schedulingAssistant.description":
      "Tìm giờ phù hợp từ trạng thái rảnh/bận và giờ làm việc đã được bảo vệ quyền riêng tư.",
    "calendar.schedulingAssistant.private": "Chỉ hiển thị trạng thái",
    "calendar.schedulingAssistant.searchForm": "Tùy chọn tìm giờ phù hợp",
    "calendar.schedulingAssistant.range": "Khoảng tìm kiếm",
    "calendar.schedulingAssistant.rangeDays": "{count} ngày",
    "calendar.schedulingAssistant.step": "Bước thời gian",
    "calendar.schedulingAssistant.minutes": "{count} phút",
    "calendar.schedulingAssistant.duration": "Thời lượng: {count} phút",
    "calendar.schedulingAssistant.search": "Tìm giờ phù hợp",
    "calendar.schedulingAssistant.searching": "Đang tìm giờ phù hợp...",
    "calendar.schedulingAssistant.noParticipants":
      "Hãy thêm ít nhất một người tham dự trước khi tìm giờ.",
    "calendar.schedulingAssistant.invalidDuration":
      "Thời lượng buổi học phải từ 15 đến 480 phút.",
    "calendar.schedulingAssistant.error":
      "Chưa thể kiểm tra lịch rảnh/bận. Hãy thử lại.",
    "calendar.schedulingAssistant.resultCount":
      "Tìm thấy {count} khung giờ gợi ý.",
    "calendar.schedulingAssistant.primaryTimezone": "Múi giờ chính",
    "calendar.schedulingAssistant.secondaryTimezone": "Múi giờ phụ",
    "calendar.schedulingAssistant.participantSummary":
      "Chi tiết khả dụng của {count} người tham dự",
    "calendar.schedulingAssistant.participantTable":
      "Trạng thái khả dụng và giờ làm việc theo người tham dự",
    "calendar.schedulingAssistant.participant": "Người tham dự",
    "calendar.schedulingAssistant.role": "Vai trò",
    "calendar.schedulingAssistant.availability": "Khả dụng",
    "calendar.schedulingAssistant.workingHours": "Giờ làm việc",
    "calendar.schedulingAssistant.status.free": "Rảnh",
    "calendar.schedulingAssistant.status.tentative": "Có thể bận",
    "calendar.schedulingAssistant.status.unknown": "Chưa rõ",
    "calendar.schedulingAssistant.status.busy": "Bận",
    "calendar.schedulingAssistant.status.outOfOffice": "Vắng mặt",
    "calendar.schedulingAssistant.statusCount": "{status}: {count}",
    "calendar.schedulingAssistant.noBlockingIntervals":
      "Rảnh · không có khoảng chặn",
    "calendar.schedulingAssistant.workingIntervalCount":
      "{count} khoảng trong giờ làm việc",
    "calendar.schedulingAssistant.noWorkingIntervals":
      "Không có giờ làm việc trong khoảng tìm kiếm",
    "calendar.schedulingAssistant.emptyTitle": "Chưa có khung giờ hợp lệ",
    "calendar.schedulingAssistant.emptyDescription":
      "Hãy mở rộng khoảng tìm kiếm hoặc thay đổi bước thời gian.",
    "calendar.schedulingAssistant.suggestionTable": "Các khung giờ được gợi ý",
    "calendar.schedulingAssistant.primaryTime": "Giờ chính",
    "calendar.schedulingAssistant.secondaryTime": "Giờ phụ",
    "calendar.schedulingAssistant.reasons": "Xung đột và lý do",
    "calendar.schedulingAssistant.actions": "Thao tác",
    "calendar.schedulingAssistant.noConflicts":
      "Không có xung đột được phát hiện",
    "calendar.schedulingAssistant.reason.requiredBusy":
      "Bắt buộc đang bận: {count}",
    "calendar.schedulingAssistant.reason.requiredOutOfOffice":
      "Bắt buộc đang vắng mặt: {count}",
    "calendar.schedulingAssistant.reason.requiredOutsideWorking":
      "Bắt buộc ngoài giờ làm việc: {count}",
    "calendar.schedulingAssistant.reason.requiredTentative":
      "Bắt buộc có thể bận: {count}",
    "calendar.schedulingAssistant.reason.requiredUnknown":
      "Bắt buộc chưa rõ: {count}",
    "calendar.schedulingAssistant.reason.optionalBusy":
      "Tùy chọn đang bận: {count}",
    "calendar.schedulingAssistant.reason.optionalOutOfOffice":
      "Tùy chọn đang vắng mặt: {count}",
    "calendar.schedulingAssistant.reason.optionalOutsideWorking":
      "Tùy chọn ngoài giờ làm việc: {count}",
    "calendar.schedulingAssistant.reason.optionalTentative":
      "Tùy chọn có thể bận: {count}",
    "calendar.schedulingAssistant.reason.optionalUnknown":
      "Tùy chọn chưa rõ: {count}",
    "calendar.schedulingAssistant.useTime": "Dùng giờ này",
    "app.loading": "Đang mở không gian học tập…",
    "app.loadingPage": "Đang tải trang…",
    "app.loadingSlow":
      "Kết nối đang chậm hơn bình thường. Bạn có thể tải lại trang.",
    "brand.product": "TutorHub",
    "brand.version": "V2",
    "nav.home": "Tổng quan",
    "nav.classrooms": "Lớp học",
    "nav.calendar": "Lịch",
    "calendar.kicker": "Không gian học tập",
    "calendar.title": "Lịch",
    "calendar.description":
      "Theo dõi lịch học theo múi giờ của bạn và lọc nhanh theo lớp.",
    "calendar.today": "Hôm nay",
    "calendar.previous": "Khoảng trước",
    "calendar.next": "Khoảng tiếp theo",
    "calendar.settings": "Tùy chọn hiển thị",
    "calendar.availabilityPolls.action": "Khảo sát thời gian",
    "calendar.workingSchedule.action": "Giờ làm việc",
    "calendar.workingSchedule.title": "Giờ làm việc và ngoại lệ",
    "calendar.workingSchedule.description":
      "Đặt các khoảng thời gian bạn thường có thể tham gia. Scheduling Assistant dùng dữ liệu này mà không tiết lộ nội dung lịch riêng.",
    "calendar.workingSchedule.close": "Đóng cài đặt giờ làm việc",
    "calendar.workingSchedule.loading": "Đang tải giờ làm việc...",
    "calendar.workingSchedule.loadError": "Chưa thể tải giờ làm việc của bạn.",
    "calendar.workingSchedule.timezone": "Múi giờ giờ làm việc",
    "calendar.workingSchedule.weekly": "Lịch làm việc hằng tuần",
    "calendar.workingSchedule.weeklyHint":
      "Mỗi ngày có thể có nhiều khoảng, tối đa 8 khoảng không chồng lấn.",
    "calendar.workingSchedule.closed": "Không làm việc",
    "calendar.workingSchedule.starts": "Bắt đầu",
    "calendar.workingSchedule.ends": "Kết thúc",
    "calendar.workingSchedule.addInterval": "Thêm khoảng giờ",
    "calendar.workingSchedule.remove": "Xóa",
    "calendar.workingSchedule.removeInterval": "Xóa khoảng giờ của {day}",
    "calendar.workingSchedule.exceptions": "Ngày ngoại lệ",
    "calendar.workingSchedule.exceptionsHint":
      "Đánh dấu ngày nghỉ, vắng mặt hoặc giờ làm việc đặc biệt.",
    "calendar.workingSchedule.addException": "Thêm ngoại lệ",
    "calendar.workingSchedule.removeException": "Xóa ngày ngoại lệ",
    "calendar.workingSchedule.date": "Ngày",
    "calendar.workingSchedule.kind": "Loại ngoại lệ",
    "calendar.workingSchedule.kind.holiday": "Ngày nghỉ",
    "calendar.workingSchedule.kind.outOfOffice": "Vắng mặt",
    "calendar.workingSchedule.kind.specialHours": "Giờ đặc biệt",
    "calendar.workingSchedule.validation":
      "Kiểm tra múi giờ, ngày, thứ tự giờ và các khoảng bị chồng lấn.",
    "calendar.workingSchedule.conflict":
      "Giờ làm việc đã thay đổi ở nơi khác. Hãy tải lại trước khi lưu.",
    "calendar.workingSchedule.saveError":
      "Không thể lưu giờ làm việc. Hãy thử lại.",
    "calendar.workingSchedule.saved": "Đã lưu giờ làm việc.",
    "calendar.workingSchedule.save": "Lưu giờ làm việc",
    "calendar.workingSchedule.saving": "Đang lưu...",
    "calendar.workingSchedule.weekday.monday": "Thứ Hai",
    "calendar.workingSchedule.weekday.tuesday": "Thứ Ba",
    "calendar.workingSchedule.weekday.wednesday": "Thứ Tư",
    "calendar.workingSchedule.weekday.thursday": "Thứ Năm",
    "calendar.workingSchedule.weekday.friday": "Thứ Sáu",
    "calendar.workingSchedule.weekday.saturday": "Thứ Bảy",
    "calendar.workingSchedule.weekday.sunday": "Chủ Nhật",
    "calendar.createSession": "Tạo buổi học",
    "calendar.editSession": "Chỉnh sửa",
    "calendar.openSessionDetails": "Xem chi tiết",
    "calendar.sessionDetailDescription":
      "Thông tin buổi học từ lịch hiện tại của bạn.",
    "calendar.sessionDetailTime": "Thời gian",
    "calendar.sessionDetailTimezone": "Múi giờ: {timezone}",
    "calendar.sessionDetailClass": "Lớp học",
    "calendar.sessionDetailStatus": "Trạng thái",
    "calendar.closeSessionDetails": "Đóng chi tiết buổi học",
    "calendar.classLabel": "Lớp học",
    "calendar.loadingClasses": "Đang tải các lớp có thể lên lịch",
    "calendar.loadMoreClasses": "Tải thêm lớp",
    "calendar.classesErrorTitle": "Chưa thể tải danh sách lớp",
    "calendar.classesErrorDescription":
      "Hãy thử lại trước khi tạo buổi học từ lịch.",
    "calendar.noSchedulableClassTitle": "Không có lớp có thể lên lịch",
    "calendar.noSchedulableClassDescription":
      "Bạn cần quyền lên lịch trong ít nhất một lớp đang hoạt động.",
    "calendar.loadingSession": "Đang tải chi tiết buổi học",
    "calendar.sessionErrorTitle": "Chưa thể mở buổi học",
    "calendar.sessionErrorDescription":
      "Chi tiết buổi học không tải được. Hãy thử lại.",
    "calendar.viewLabel": "Chế độ xem lịch",
    "calendar.view.day": "Ngày",
    "calendar.view.work_week": "Tuần làm việc",
    "calendar.view.week": "Tuần",
    "calendar.view.month": "Tháng",
    "calendar.view.agenda": "Lịch biểu",
    "calendar.sidebarLabel": "Điều hướng và bộ lọc lịch",
    "calendar.miniMonthLabel": "Lịch tháng nhỏ",
    "calendar.searchLabel": "Tìm trong lịch",
    "calendar.searchPlaceholder": "Tên buổi học hoặc lớp học",
    "calendar.applySearch": "Tìm",
    "calendar.filterType": "Loại lịch",
    "calendar.filterClass": "Lớp học",
    "calendar.filterStatus": "Trạng thái",
    "calendar.filter.class_session": "Buổi học",
    "calendar.filter.scheduled": "Đã lên lịch",
    "calendar.filter.cancelled": "Đã hủy",
    "calendar.clearFilters": "Xóa bộ lọc",
    "calendar.noClassFilters": "Lớp sẽ xuất hiện khi có lịch trong khoảng này.",
    "calendar.loading": "Đang tải lịch",
    "calendar.emptyTitle": "Chưa có lịch trong khoảng này",
    "calendar.emptyDescription":
      "Các buổi học được lên lịch sẽ xuất hiện tại đây.",
    "calendar.filteredEmptyTitle": "Không có lịch phù hợp",
    "calendar.filteredEmptyDescription":
      "Hãy thay đổi từ khóa, lớp hoặc trạng thái đang lọc.",
    "calendar.errorTitle": "Chưa thể tải lịch",
    "calendar.errorDescription":
      "Dịch vụ lịch tạm thời chưa sẵn sàng. Dữ liệu đã tải trước đó vẫn được giữ lại.",
    "calendar.forbiddenTitle": "Chưa thể mở lịch",
    "calendar.forbiddenDescription":
      "Phiên hiện tại không có quyền xem lịch của workspace này.",
    "calendar.offlineTitle": "Lịch đang ngoại tuyến",
    "calendar.offlineDescription":
      "Kết nối lại để tải dữ liệu mới. Lịch đã lưu tạm vẫn có thể được hiển thị.",
    "calendar.offlineCached":
      "Bạn đang ngoại tuyến; lịch bên dưới là dữ liệu đã lưu và có thể chưa cập nhật.",
    "calendar.degraded":
      "Không thể làm mới lịch; đang hiển thị dữ liệu gần nhất.",
    "calendar.retry": "Thử lại",
    "calendar.loadMore": "Tải thêm lịch",
    "calendar.loadingMore": "Đang tải thêm...",
    "calendar.loadMoreError": "Không thể tải trang lịch tiếp theo.",
    "calendar.fallbackTitle": "Chế độ lịch biểu dễ đọc",
    "calendar.fallbackDescription":
      "Đang hiển thị lịch biểu dễ đọc với đầy đủ nội dung trong khoảng đã chọn.",
    "calendar.keyboardAlternative": "Mở lịch biểu thay thế cho bàn phím",
    "calendar.undoAvailable": "Đã lưu thay đổi thời gian.",
    "calendar.undo": "Hoàn tác",
    "calendar.agendaTitle": "Lịch biểu",
    "calendar.agendaCount": "Đang hiển thị {count} mục lịch",
    "calendar.sessionType": "Buổi học",
    "calendar.classFallback": "Lớp học",
    "calendar.viewerTimezone": "Múi giờ của bạn: {timezone}",
    "calendar.secondaryTimezone": "Múi giờ phụ {timezone}: {time}",
    "calendar.openClass": "Mở lớp học",
    "calendar.manageInClass": "Quản lý trong lớp",
    "calendar.editInClass": "Chỉnh sửa trong lớp",
    "calendar.cancelInClass": "Quản lý hủy trong lớp",
    "calendar.status.scheduled": "Đã lên lịch",
    "calendar.status.cancelled": "Đã hủy",
    "calendar.status.other": "{status}",
    "calendar.preferencesTitle": "Tùy chọn hiển thị lịch",
    "calendar.preferencesDescription":
      "Các lựa chọn này được lưu riêng cho bạn trong workspace hiện tại.",
    "calendar.viewerTimezoneLabel": "Múi giờ hiển thị",
    "calendar.localeLabel": "Ngôn ngữ định dạng",
    "calendar.timeFormatLabel": "Định dạng giờ",
    "calendar.timeFormat12": "12 giờ",
    "calendar.timeFormat24": "24 giờ",
    "calendar.weekStartLabel": "Ngày bắt đầu tuần",
    "calendar.weekStartMonday": "Thứ Hai",
    "calendar.weekStartSunday": "Chủ Nhật",
    "calendar.defaultViewLabel": "Chế độ xem mặc định",
    "calendar.densityLabel": "Mật độ hiển thị",
    "calendar.densityComfortable": "Thoải mái",
    "calendar.densityCompact": "Gọn",
    "calendar.timeScaleLabel": "Tỷ lệ thời gian",
    "calendar.timeScaleMinutes": "{count} phút",
    "calendar.secondaryTimezoneLabel": "Múi giờ phụ",
    "calendar.secondaryTimezoneHint": "Để trống nếu bạn chỉ cần một múi giờ.",
    "calendar.timezoneInvalid": "Hãy nhập tên múi giờ IANA hợp lệ.",
    "calendar.preferencesSave": "Lưu tùy chọn",
    "calendar.preferencesSaving": "Đang lưu...",
    "calendar.preferencesCancel": "Hủy",
    "calendar.preferencesSaved": "Đã lưu tùy chọn hiển thị.",
    "calendar.preferencesError": "Không thể lưu tùy chọn. Hãy thử lại.",
    "calendar.preferencesConflict":
      "Tùy chọn đã thay đổi ở nơi khác. Hãy tải lại trước khi lưu.",
    "calendar.preferencesReload": "Tải lại",
    "calendar.closePreferences": "Đóng tùy chọn lịch",
    "nav.messages": "Tin nhắn",
    "nav.lavie": "Lavie AI",
    "conversations.kicker": "Không gian trao đổi",
    "conversations.title": "Tin nhắn",
    "conversations.description":
      "Mở các cuộc trò chuyện trực tiếp và của lớp trong workspace hiện tại.",
    "conversations.createAction": "Bắt đầu trò chuyện",
    "conversations.createDialogTitle": "Bắt đầu trò chuyện trực tiếp",
    "conversations.createDialogDescription":
      "Nhập chính xác email của một thành viên đang hoạt động trong workspace này.",
    "conversations.targetEmailLabel": "Email thành viên",
    "conversations.targetEmailHint":
      "TutorHub chỉ kết nối các thành viên trong cùng workspace.",
    "conversations.targetEmailRequired": "Hãy nhập email thành viên.",
    "conversations.targetEmailInvalid": "Hãy nhập địa chỉ email hợp lệ.",
    "conversations.closeDialog": "Đóng biểu mẫu trò chuyện",
    "conversations.cancel": "Hủy",
    "conversations.create": "Tạo trò chuyện",
    "conversations.creating": "Đang tạo...",
    "conversations.createError":
      "Không thể bắt đầu trò chuyện. Thành viên có thể không khả dụng hoặc bạn chưa có quyền.",
    "conversations.created": "Đã mở cuộc trò chuyện {title}.",
    "conversations.listTitle": "Cuộc trò chuyện",
    "conversations.loading": "Đang tải cuộc trò chuyện",
    "conversations.loadedCount": "Đã tải {count} cuộc trò chuyện",
    "conversations.emptyTitle": "Chưa có cuộc trò chuyện",
    "conversations.emptyDescription":
      "Bắt đầu trò chuyện trực tiếp hoặc mở trao đổi từ trang lớp học.",
    "conversations.refresh": "Làm mới",
    "conversations.refreshing": "Đang làm mới...",
    "conversations.refreshError":
      "Không thể làm mới. Danh sách đã tải vẫn được giữ lại.",
    "conversations.loadMore": "Tải thêm cuộc trò chuyện",
    "conversations.loadingMore": "Đang tải thêm...",
    "conversations.loadMoreError":
      "Không thể tải trang tiếp theo. Danh sách hiện tại vẫn được giữ lại.",
    "conversations.errorTitle": "Chưa thể tải cuộc trò chuyện",
    "conversations.errorDescription":
      "Dịch vụ trò chuyện tạm thời chưa sẵn sàng.",
    "conversations.forbiddenTitle": "Không thể mở khu vực trò chuyện",
    "conversations.forbiddenDescription":
      "Phiên hiện tại không có quyền xem cuộc trò chuyện trong workspace này.",
    "conversations.detailPromptTitle": "Chọn một cuộc trò chuyện",
    "conversations.detailPromptDescription":
      "Chọn từ danh sách để xem thông tin và thành viên.",
    "conversations.welcomeTitle": "Chào mừng đến với {brand}!",
    "conversations.welcomeDescription":
      "Khám phá những công cụ giúp bạn trò chuyện, giảng dạy và học tập cùng lớp học trực tuyến.",
    "conversations.welcomeHint":
      "Chọn một cuộc trò chuyện ở danh sách bên trái để bắt đầu nhắn tin.",
    "messagesWelcome.label": "Giới thiệu tính năng TutorHub",
    "messagesWelcome.carousel": "trình chiếu",
    "messagesWelcome.slide": "slide",
    "messagesWelcome.slideLabel": "{index} / {total}: {title}",
    "messagesWelcome.previous": "Slide trước",
    "messagesWelcome.next": "Slide tiếp theo",
    "messagesWelcome.picker": "Chọn slide",
    "messagesWelcome.goTo": "Đến slide {index}: {title}",
    "messagesWelcome.pause": "Tạm dừng trình chiếu",
    "messagesWelcome.play": "Phát trình chiếu",
    "messagesWelcome.chatTitle": "Nhắn tin lớp học & trò chuyện riêng",
    "messagesWelcome.chatBody":
      "Trao đổi cùng cả lớp trong **kênh lớp học** hoặc nhắn riêng cho **thầy cô, bạn học** chỉ bằng email.",
    "messagesWelcome.roomTitle": "Phòng học trực tuyến",
    "messagesWelcome.roomBody":
      "Học trực tiếp với **video, âm thanh** và **chia sẻ màn hình** ngay trên trình duyệt.",
    "messagesWelcome.roomAction": "Vào lớp học",
    "messagesWelcome.whiteboardTitle": "Bảng trắng cộng tác",
    "messagesWelcome.whiteboardBody":
      "Cùng **vẽ, ghi chú và giải bài** theo thời gian thực trên bảng trắng chung của phòng học.",
    "messagesWelcome.filesTitle": "Tài liệu & trình chiếu PDF",
    "messagesWelcome.filesBody":
      "Tải tài liệu lên phòng học, **trình chiếu PDF** cho cả lớp và **chú thích** ngay trên từng trang.",
    "messagesWelcome.calendarTitle": "Lịch học & nhắc lịch",
    "messagesWelcome.calendarBody":
      "Xem **lịch học** của mọi lớp ở một nơi và nhận **lời nhắc** trước giờ vào học.",
    "messagesWelcome.calendarAction": "Xem lịch học",
    "messagesWelcome.codeTitle": "Code cùng nhau trong lớp",
    "messagesWelcome.codeBody":
      "Viết và **chạy mã** Python, JavaScript, SQL… ngay trong phòng học, không cần cài đặt thêm.",
    "messagesWelcome.classesAction": "Mở lớp học",
    "conversations.detailLoading": "Đang tải cuộc trò chuyện",
    "conversations.detailErrorTitle": "Chưa thể mở cuộc trò chuyện",
    "conversations.detailErrorDescription":
      "Không thể tải thông tin lúc này. Hãy thử lại.",
    "conversations.notFoundTitle": "Cuộc trò chuyện không khả dụng",
    "conversations.notFoundDescription":
      "Cuộc trò chuyện không tồn tại hoặc phiên hiện tại không còn quyền truy cập.",
    "conversations.directKind": "Trực tiếp",
    "conversations.classKind": "Lớp học",
    "conversations.roomKind": "Phòng học",
    "conversations.updatedLabel": "Cập nhật gần nhất",
    "conversations.readOnly": "Chỉ đọc",
    "conversations.ready": "Đang hoạt động",
    "conversations.readOnlyDescription":
      "Lịch sử được giữ lại nhưng phiên hiện tại không thể gửi tin nhắn mới.",
    "conversations.corePlaceholderTitle": "Cuộc trò chuyện đã sẵn sàng",
    "conversations.corePlaceholderDescription":
      "Tin nhắn bền vững sẽ được bổ sung trong bước phát triển tiếp theo.",
    "conversations.messagesTitle": "Lịch sử tin nhắn",
    "conversations.unreadBadge": "{count} chưa đọc",
    "conversations.unseenReactionLine":
      "{name} đã thả cảm xúc {reaction} vào tin nhắn của bạn",
    "conversations.unseenReactionLineMany":
      "Có cảm xúc mới trên {count} tin nhắn của bạn, mới nhất: {name} đã thả {reaction}",
    "conversations.unseenReactionSomeone": "Ai đó",
    "conversations.messagesRefresh": "Làm mới tin nhắn",
    "conversations.messagesRefreshing": "Đang làm mới tin nhắn...",
    "conversations.messagesLoading": "Đang tải lịch sử tin nhắn",
    "conversations.messagesForbiddenTitle": "Không thể xem tin nhắn",
    "conversations.messagesForbiddenDescription":
      "Phiên hiện tại không còn quyền đọc lịch sử này.",
    "conversations.messagesUnavailableTitle": "Lịch sử không khả dụng",
    "conversations.messagesUnavailableDescription":
      "Cuộc trò chuyện không tồn tại hoặc bạn không còn quyền truy cập.",
    "conversations.messagesErrorTitle": "Chưa thể tải tin nhắn",
    "conversations.messagesErrorDescription":
      "Kiểm tra kết nối rồi thử tải lại lịch sử.",
    "conversations.messagesRefreshError":
      "Không thể làm mới. Lịch sử đã tải vẫn được giữ lại.",
    "conversations.messagesEmptyTitle": "Chưa có tin nhắn",
    "conversations.messagesEmptyDescription":
      "Tin nhắn đầu tiên sẽ xuất hiện tại đây sau khi được lưu.",
    "conversations.messagesLoadOlder": "Tải tin nhắn cũ hơn",
    "conversations.messagesLoadingOlder": "Đang tải tin nhắn cũ hơn...",
    "conversations.messagesOlderError":
      "Không thể tải phần lịch sử cũ hơn. Hãy thử lại.",
    "conversations.messagesHistoryLabel": "Lịch sử tin nhắn bền vững",
    "conversations.messageDeleted": "Tin nhắn đã được thu hồi",
    "conversations.messageModerated": "Tin nhắn đã bị giáo viên gỡ",
    "conversations.messageEdited": "Đã chỉnh sửa",
    "conversations.markReadError": "Chưa thể cập nhật mốc đã đọc. Hãy thử lại.",
    "conversations.composerLabel": "Tin nhắn mới",
    "conversations.composerPlaceholder": "Nhập nội dung tin nhắn",
    "conversations.composerHint": "Nhấn Ctrl+Enter hoặc Command+Enter để gửi.",
    "conversations.messageRequired": "Hãy nhập nội dung tin nhắn.",
    "conversations.messageTooLong":
      "Tin nhắn phải tối đa 4.000 ký tự và 16 KiB sau khi chuẩn hóa.",
    "conversations.messageSent": "Tin nhắn đã được lưu.",
    "conversations.messageSending": "Đang gửi...",
    "conversations.messageRetry": "Gửi lại",
    "conversations.messageSend": "Gửi tin nhắn",
    "conversations.messageSendForbidden":
      "Bạn không còn quyền gửi tin nhắn trong cuộc trò chuyện này.",
    "conversations.messageSendUnavailable":
      "Cuộc trò chuyện không còn khả dụng.",
    "conversations.messageSendConflict":
      "Trạng thái cuộc trò chuyện đã thay đổi. Làm mới rồi thử lại.",
    "conversations.messageSendRateLimited":
      "Bạn đang gửi quá nhanh. Hãy chờ rồi thử lại.",
    "conversations.messageSendError":
      "Không thể lưu tin nhắn. Bạn có thể gửi lại với cùng nội dung.",
    "conversations.classActionTitle": "Trao đổi lớp học",
    "conversations.classActionDescription":
      "Mở cuộc trò chuyện được quản lý theo thành viên lớp hiện tại.",
    "conversations.classActionButton": "Mở trao đổi lớp",
    "conversations.classActionOpening": "Đang mở...",
    "conversations.classActionError": "Không thể mở trao đổi lớp. Hãy thử lại.",
    "conversations.classActionConcealed":
      "Trao đổi lớp không khả dụng hoặc bạn không còn quyền truy cập.",
    "conversations.headerDescription":
      "Trò chuyện trực tiếp, trao đổi lớp và phòng học trong workspace hiện tại.",
    "conversations.searchLabel": "Tìm cuộc trò chuyện",
    "conversations.searchPlaceholder": "Tìm",
    "conversations.searchClear": "Xóa tìm kiếm",
    "conversations.shortcutsTitle": "Lối tắt",
    "conversations.shortcutDirect": "Nhắn tin trực tiếp bằng email",
    "conversations.shortcutDirectHint":
      "Mở trò chuyện riêng với một thành viên workspace",
    "conversations.shortcutClasses": "Tìm hoặc tham gia lớp học",
    "conversations.shortcutClassesHint":
      "Mở Tab Lớp học để tìm lớp hoặc nhập mã mời",
    "conversations.filtersLabel": "Lọc cuộc trò chuyện",
    "conversations.filterAll": "Tất cả",
    "conversations.filterUnread": "Chưa đọc",
    "conversations.filterClass": "Lớp học",
    "conversations.filterDirect": "Trực tiếp",
    "conversations.filterRoom": "Phòng trực tuyến",
    "conversations.filterCategory": "Phân loại",
    "conversations.filterCategoryActive": "Phân loại: {category}",
    "conversations.favoritesSection": "Đã ghim",
    "conversations.chatsSection": "Trò chuyện",
    "conversations.pin": "Ghim {title}",
    "conversations.unpin": "Bỏ ghim {title}",
    "conversations.pinCurrent": "Ghim cuộc trò chuyện",
    "conversations.unpinCurrent": "Bỏ ghim cuộc trò chuyện",
    "conversations.rowOptions": "Tùy chọn cho {title}",
    "conversations.rowOptionsTooltip": "Thêm",
    "conversations.menuPin": "Ghim hội thoại",
    "conversations.menuUnpin": "Bỏ ghim hội thoại",
    "conversations.menuMarkRead": "Đánh dấu đã đọc",
    "conversations.menuMarkUnread": "Đánh dấu chưa đọc",
    "conversations.menuMute": "Tắt thông báo",
    "conversations.menuUnmute": "Mở lại thông báo",
    "conversations.mute1h": "Trong 1 giờ",
    "conversations.mute4h": "Trong 4 giờ",
    "conversations.mute8am": "Cho đến 8:00 AM",
    "conversations.muteForever": "Cho đến khi được mở lại",
    "conversations.menuDelete": "Xóa cuộc trò chuyện",
    "conversations.deleteTitle": "Xóa cuộc trò chuyện?",
    "conversations.deleteDescription":
      "Toàn bộ lịch sử trò chuyện hiện tại với “{title}” sẽ bị xóa ở phía bạn. Các thành viên khác vẫn giữ nguyên tin nhắn. Khi có tin nhắn mới, cuộc trò chuyện sẽ hiện lại từ tin nhắn đó.",
    "conversations.deleteConfirm": "Xóa",
    "conversations.statusPinned": "Đã ghim",
    "conversations.statusMuted": "Đã tắt thông báo",
    "conversations.statusMarkedUnread": "Đánh dấu chưa đọc",
    "conversations.pinnedFeedback": "Đã ghim {title}.",
    "conversations.unpinnedFeedback": "Đã bỏ ghim {title}.",
    "conversations.markedReadFeedback": "Đã đánh dấu đã đọc {title}.",
    "conversations.markedUnreadFeedback": "Đã đánh dấu chưa đọc {title}.",
    "conversations.mutedFeedback": "Đã tắt thông báo {title}.",
    "conversations.unmutedFeedback": "Đã mở lại thông báo {title}.",
    "conversations.deletedFeedback": "Đã xóa cuộc trò chuyện {title}.",
    "conversations.rowReadError":
      "Chưa thể đánh dấu đã đọc {title}. Hãy thử lại.",
    "conversations.noMatchTitle": "Không có cuộc trò chuyện phù hợp",
    "conversations.noMatchDescription":
      "Thử từ khóa khác hoặc chọn bộ lọc Tất cả.",
    "conversations.matchCount": "{count} cuộc trò chuyện phù hợp",
    "conversations.youPrefix": "Bạn",
    "conversations.attachmentPreview": "Đã gửi tệp đính kèm",
    "conversations.backToList": "Tin nhắn",
    "conversations.openClass": "Vào lớp học",
    "conversations.openRoom": "Vào phòng học",
    "conversations.openMaterials": "Kho tài liệu lớp",
    "conversations.chatTab": "Chat",
    "conversations.detailNavLabel": "Điều hướng cuộc trò chuyện",
    "conversations.messagesSearchOpen": "Tìm trong cuộc trò chuyện",
    "conversations.messagesSearchLabel": "Tìm trong tin nhắn đã tải",
    "conversations.messagesSearchClose": "Đóng tìm kiếm tin nhắn",
    "conversations.messagesSearchCount": "{count} tin nhắn khớp",
    // MSG-INFO-PANEL-01: conversation info panel (Telegram-style).
    "conversationInfo.toggle": "Thông tin hội thoại",
    "conversationInfo.title": "Thông tin hội thoại",
    "conversationInfo.close": "Đóng thông tin hội thoại",
    "conversationInfo.cancelSelect": "Hủy chọn ảnh",
    "conversationInfo.selectedCount": "Đã chọn {count}",
    "conversationInfo.moreOptions": "Tùy chọn hội thoại",
    "conversationInfo.menuSelect": "Chọn ảnh",
    "conversationInfo.menuSearch": "Tìm trong hội thoại",
    "conversationInfo.kindDirect": "Trò chuyện riêng",
    "conversationInfo.kindClass": "Nhóm lớp",
    "conversationInfo.kindRoom": "Phòng học trực tuyến",
    "conversationInfo.classStatusActive": "Đang hoạt động",
    "conversationInfo.classStatusDraft": "Bản nháp",
    "conversationInfo.classStatusArchived": "Đã lưu trữ",
    "conversationInfo.roomStatusScheduled": "Đã lên lịch",
    "conversationInfo.roomStatusOpen": "Đang mở",
    "conversationInfo.roomStatusEnded": "Đã kết thúc",
    "conversationInfo.roomStatusCancelled": "Đã hủy",
    "conversationInfo.actionsLabel": "Thao tác nhanh",
    "conversationInfo.actionMute": "Tắt tiếng",
    "conversationInfo.actionUnmute": "Bật tiếng",
    "conversationInfo.actionPin": "Ghim",
    "conversationInfo.actionUnpin": "Bỏ ghim",
    "conversationInfo.actionSearch": "Tìm",
    "conversationInfo.actionClass": "Lớp học",
    "conversationInfo.actionRoom": "Vào phòng",
    "conversationInfo.detailsLabel": "Chi tiết hội thoại",
    "conversationInfo.rowMembers": "Thành viên",
    "conversationInfo.rowCreated": "Ngày tạo cuộc trò chuyện",
    "conversationInfo.rowClassStatus": "Trạng thái lớp",
    "conversationInfo.rowRoomStatus": "Trạng thái phòng",
    "conversationInfo.rowSessions": "Lịch buổi học",
    "conversationInfo.rowMaterials": "Tài liệu lớp học",
    "conversationInfo.rowClassMembers": "Thành viên lớp",
    "conversationInfo.rowOpensInClass": "Mở trong trang lớp",
    "conversationInfo.rowJoinRoom": "Vào phòng học",
    "conversationInfo.rowJoinRoomHint": "Phòng đang mở",
    "conversationInfo.rowAccess": "Quyền của bạn",
    "conversationInfo.accessReadOnly": "Chỉ đọc",
    "conversationInfo.accessCanPost": "Có thể gửi tin nhắn",
    "conversationInfo.deleteHint": "Chỉ xóa lịch sử ở phía bạn",
    "conversationInfo.tabsLabel": "Nội dung đã chia sẻ",
    "conversationInfo.tabMedia": "Ảnh",
    "conversationInfo.tabFiles": "Tệp",
    "conversationInfo.tabLinks": "Liên kết",
    "conversationInfo.loading": "Đang tải nội dung đã chia sẻ",
    "conversationInfo.emptyMediaTitle": "Chưa có ảnh nào",
    "conversationInfo.emptyMediaHint":
      "Ảnh gửi trong cuộc trò chuyện sẽ xuất hiện ở đây.",
    "conversationInfo.emptyFilesTitle": "Chưa có tệp nào",
    "conversationInfo.emptyFilesHint":
      "Tệp gửi trong cuộc trò chuyện sẽ xuất hiện ở đây.",
    "conversationInfo.emptyLinksTitle": "Chưa có liên kết nào",
    "conversationInfo.emptyLinksHint":
      "Liên kết gửi trong cuộc trò chuyện sẽ xuất hiện ở đây.",
    "conversationInfo.emptyMoreHint":
      "Chưa thấy trong các tin nhắn đã tải. Tải thêm tin nhắn cũ để tìm tiếp.",
    "conversationInfo.errorTitle": "Không tải được nội dung",
    "conversationInfo.errorHint": "Kiểm tra kết nối rồi thử lại.",
    "conversationInfo.requestID": "Mã yêu cầu: {id}",
    "conversationInfo.forbiddenTitle": "Bạn không có quyền xem mục này",
    "conversationInfo.forbiddenHint":
      "Quyền truy cập cuộc trò chuyện của bạn đã thay đổi hoặc cuộc trò chuyện không còn tồn tại.",
    "conversationInfo.loadMore": "Tải thêm",
    "conversationInfo.loadingMore": "Đang tải thêm…",
    "conversationInfo.loadMoreFailed": "Không tải thêm được. Hãy thử lại.",
    "conversationInfo.loadedHint":
      "Đang hiển thị nội dung từ các tin nhắn đã tải.",
    "conversationInfo.openPhoto": "Mở ảnh {name}",
    "conversationInfo.selectPhoto": "Chọn ảnh {name}",
    "conversationInfo.retryPhoto": "Không tải được ảnh {name}. Thử lại",
    "conversationInfo.photoError": "Không tải được ảnh",
    "conversationInfo.photoLoading": "Đang tải ảnh",
    "conversationInfo.fileShowInChat": "Xem {name} trong đoạn chat",
    "conversationInfo.linkShowInChat": "Xem liên kết {host} trong đoạn chat",
    "conversationInfo.opensInNewTab": "(mở trong thẻ mới)",
    "conversationInfo.download": "Tải xuống",
    "conversationInfo.downloadFile": "Tải xuống {name}",
    "conversationInfo.downloadFailed": "Không tải xuống được tệp. Hãy thử lại.",
    "conversationInfo.downloadedCount": "Đã tải xuống {count} ảnh",
    "conversationInfo.dismiss": "Đóng thông báo",
    "conversationInfo.selectionToolbar": "Thao tác với ảnh đã chọn",
    "conversationInfo.showInChat": "Xem trong đoạn chat",
    "conversationInfo.showInChatShort": "Xem trong chat",
    "conversationInfo.cancel": "Hủy",
    "conversationInfo.you": "Bạn",
    "conversationInfo.viewerTitle": "Trình xem ảnh: {name}",
    "conversationInfo.viewerCounter": "{index} / {total}",
    "conversationInfo.viewerPrevious": "Ảnh trước",
    "conversationInfo.viewerNext": "Ảnh tiếp theo",
    "conversationInfo.viewerClose": "Đóng trình xem ảnh",
    "conversationInfo.viewerFilmstrip": "Ảnh trong cuộc trò chuyện",
    "conversationInfo.viewerShowPhoto": "Xem ảnh thứ {index}",
    "conversations.messagesSearchEmpty":
      "Không có tin nhắn khớp trong phần lịch sử đã tải.",
    "conversations.today": "Hôm nay",
    "conversations.yesterday": "Hôm qua",
    "conversations.messageActions": "Thao tác với tin nhắn của {name}",
    "conversations.reply": "Trả lời",
    "conversations.copy": "Sao chép",
    "conversations.copied": "Đã sao chép tin nhắn.",
    "conversations.copyError":
      "Không thể sao chép. Hãy chọn và sao chép thủ công.",
    "conversations.editCancel": "Hủy",
    "conversations.editConflict":
      "Tin nhắn đã thay đổi ở nơi khác. Làm mới rồi thử lại.",
    "conversations.recall": "Thu hồi",
    "conversations.recallConfirm": "Thu hồi tin nhắn này với mọi người?",
    "conversations.recalling": "Đang thu hồi...",
    "conversations.recallError": "Không thể thu hồi tin nhắn. Hãy thử lại.",
    "conversations.recallWindowExpired":
      "Chỉ có thể thu hồi tin nhắn trong vòng 24 giờ sau khi gửi.",
    "conversations.moderateRemove": "Gỡ tin nhắn",
    "conversations.moderateConfirm": "Gỡ tin nhắn này với mọi người?",
    "conversations.moderating": "Đang gỡ...",
    "conversations.moderateError": "Không thể gỡ tin nhắn. Hãy thử lại.",
    "conversations.moderationForbidden":
      "Chỉ giáo viên của cuộc trò chuyện mới gỡ được tin nhắn của người khác.",
    "conversations.replyTargetUnavailable":
      "Tin nhắn gốc đã được thu hồi hoặc bị gỡ. Hãy gửi lại mà không trả lời.",
    "conversations.replyingTo": "Đang trả lời {name}",
    "conversations.replyCancel": "Hủy trả lời",
    "conversations.quotePrefix": "Trích dẫn",
    "conversations.replyQuoteOpen": "Xem tin gốc của {name}: {excerpt}",
    "conversations.replyRecalled": "Tin nhắn đã được thu hồi",
    "conversations.replyModerated": "Tin nhắn đã bị giáo viên gỡ",
    "conversations.replyHiddenForYou": "Bạn đã xóa tin này ở phía bạn",
    "conversations.replyAttachment": "Tệp đính kèm",
    "conversations.contextViewing": "Đang xem tin nhắn cũ hơn",
    "conversations.contextLoading": "Đang tải đoạn hội thoại cũ…",
    "conversations.contextBack": "Quay lại tin mới nhất",
    "conversations.lastMessageSticker": "[Sticker]",
    "conversations.lastMessageContactCard": "[Danh thiếp]",
    "conversations.lastMessageInstantClass": "[Lớp học tạm thời]",
    "conversations.lastMessagePoll": "[Bình chọn]",
    "conversations.lastMessageLavieShare": "[Lavie AI]",
    "conversations.lavieShareEyebrow": "Lavie AI",
    "conversations.lavieShareLabel": "Chia sẻ từ Lavie AI: {title}",
    "conversations.lavieShareKindTurn": "Hỏi đáp",
    "conversations.lavieShareKindArtifact": "Artifact · {type} v{version}",
    "conversations.lavieShareNote": "Lời nhắn",
    "conversations.lavieShareOpenTurn": "Xem hỏi đáp",
    "conversations.lavieShareOpenSimulation": "Mở mô phỏng",
    "conversations.lavieShareOpenQuiz": "Làm bài trắc nghiệm",
    "conversations.lavieShareOpenArtifact": "Xem artifact",
    "conversations.lavieShareLoading": "Đang mở nội dung Lavie…",
    "conversations.attachmentsLabel": "Tệp đính kèm",
    "conversations.attachmentOpen": "Mở {name}",
    "conversations.attachmentError": "Không thể mở tệp đính kèm. Hãy thử lại.",
    "conversations.mention": "Nhắc tên thành viên",
    "chatFormat.toggle": "Định dạng văn bản",
    "chatFormat.toolbar": "Thanh định dạng văn bản",
    "chatFormat.withShortcut": "{label} ({shortcut})",
    "chatFormat.undo": "Hoàn tác",
    "chatFormat.redo": "Làm lại",
    "chatFormat.size": "Cỡ chữ",
    "chatFormat.sizeSmall": "Nhỏ",
    "chatFormat.sizeNormal": "Bình thường",
    "chatFormat.sizeLarge": "Lớn",
    "chatFormat.sizeHuge": "Rất lớn",
    "chatFormat.bold": "In đậm",
    "chatFormat.italic": "In nghiêng",
    "chatFormat.underline": "Gạch chân",
    "chatFormat.strike": "Gạch ngang",
    "chatFormat.color": "Màu chữ",
    "chatFormat.colorDefault": "Mặc định",
    "chatFormat.colorRed": "Đỏ",
    "chatFormat.colorOrange": "Cam",
    "chatFormat.colorGreen": "Xanh lá",
    "chatFormat.colorBlue": "Xanh dương",
    "chatFormat.colorPurple": "Tím",
    "chatFormat.colorGray": "Xám",
    "chatFormat.align": "Căn lề",
    "chatFormat.alignLeft": "Căn trái",
    "chatFormat.alignCenter": "Căn giữa",
    "chatFormat.alignRight": "Căn phải",
    "chatFormat.numbered": "Danh sách đánh số",
    "chatFormat.bulleted": "Danh sách dấu đầu dòng",
    "chatFormat.clear": "Xóa định dạng",
    "chatFormat.codeBlock": "Khối mã",
    "chatFormat.codeLanguage": "Ngôn ngữ mã: {language}",
    "chatFormat.codeOptions": "Tùy chọn khối mã",
    "chatFormat.codeToText": "Chuyển thành văn bản thường",
    "chatFormat.codeRemove": "Xóa khung mã",
    "chatFormat.codeInput": "Mã {language}",
    "chatFormat.codeHint":
      "Trong khối mã: Enter để xuống dòng, {send} để gửi, Esc hoặc Enter trên dòng trống cuối để thoát khối mã.",
    "chatFormat.codeCardLabel": "Khối mã {language}, {count} dòng",
    "chatFormat.codeCopy": "Sao chép",
    "chatFormat.codeCopied": "Đã sao chép",
    "chatFormat.codeCopyFailed": "Không thể sao chép",
    "conversations.mentionEmpty": "Chưa có thành viên để nhắc tên",
    "chatActions.reactQuick": "Thả {reaction}",
    "chatActions.reactHint":
      "Rê chuột, nhấn giữ hoặc nhấn mũi tên lên để chọn cảm xúc khác.",
    "chatActions.reactionPicker": "Chọn cảm xúc",
    "chatActions.reactionRemove": "Gỡ cảm xúc",
    "chatActions.reactionLike": "Thích",
    "chatActions.reactionLove": "Yêu thích",
    "chatActions.reactionHaha": "Haha",
    "chatActions.reactionWow": "Wow",
    "chatActions.reactionSad": "Buồn",
    "chatActions.reactionAngry": "Phẫn nộ",
    "chatActions.reactionSummaryOpen":
      "{count} cảm xúc {emojis}. Xem ai đã thả cảm xúc",
    "chatActions.reacted": "Đã thả cảm xúc {reaction}.",
    "chatActions.reactionCount": "{count} cảm xúc {emojis}",
    "chatActions.reactionRemoved": "Đã gỡ cảm xúc.",
    "chatActions.reactionDetailsTitle": "Biểu cảm",
    "chatActions.reactionDetailsDescription":
      "Những người đã bày tỏ cảm xúc với tin nhắn của {name}.",
    "chatActions.reactionTabAll": "Tất cả, {count} cảm xúc",
    "chatActions.reactionTabAllShort": "Tất cả",
    "chatActions.reactionItem": "{reaction} {count}",
    "chatActions.reactionYou": "Bạn",
    "chatActions.reactionSomeone": "Thành viên",
    "chatActions.reactionRemoveMine": "Gỡ cảm xúc của bạn",
    "chatActions.reactionFormerMember": "Thành viên cũ",
    "chatActions.reactionListLoading": "Đang tải danh sách biểu cảm…",
    "chatActions.reactionListEmpty": "Chưa có ai thả cảm xúc này.",
    "chatActions.reactionListError": "Không tải được danh sách biểu cảm.",
    "chatActions.reactionListForbidden":
      "Bạn không còn quyền xem biểu cảm của tin nhắn này.",
    "chatActions.reactionListRetry": "Thử lại",
    "chatActions.reactionListMore": "Xem thêm",
    "chatActions.reactionMessageGone":
      "Tin nhắn đã bị thu hồi, không còn biểu cảm để xem.",
    "chatActions.reactionCapReached": "Đã đạt tối đa 99 lượt",
    "chatActions.reactionFailed": "Không lưu được cảm xúc. Vui lòng thử lại.",
    "chatActions.reactionRateLimited":
      "Bạn thả cảm xúc quá nhanh. Vui lòng thử lại sau ít phút.",
    "chatActions.reactionUnavailable":
      "Tin nhắn đã bị thu hồi nên không thể thả cảm xúc.",
    "chatActions.reactionReadOnly":
      "Cuộc trò chuyện này chỉ đọc, không thể thả cảm xúc.",
    "chatActions.more": "Thêm",
    "chatActions.forward": "Chuyển tiếp",
    "chatActions.forwardTitle": "Chuyển tiếp",
    "chatActions.forwardDescription":
      "Chọn cuộc trò chuyện để gửi một bản sao của tin nhắn này.",
    "chatActions.forwardClose": "Đóng",
    "chatActions.forwardDone": "Xong",
    "chatActions.forwardPreviewLabel": "Tin nhắn của {name}",
    "chatActions.forwardSearch": "Tìm kiếm cuộc trò chuyện",
    "chatActions.forwardRecent": "Gần đây",
    "chatActions.forwardSend": "Gửi",
    "chatActions.forwardSending": "Đang gửi",
    "chatActions.forwardSent": "Đã gửi",
    "chatActions.forwardRetry": "Thử lại",
    "chatActions.forwardSendLabel": "Gửi tới {title}",
    "chatActions.forwardSendingLabel": "Đang gửi tới {title}",
    "chatActions.forwardSentLabel": "Đã gửi tới {title}",
    "chatActions.forwardRetryLabel": "Thử lại gửi tới {title}",
    "chatActions.forwardSendingTo": "Đang chuyển tiếp tới {title}.",
    "chatActions.forwardSentTo": "Đã chuyển tiếp tới {title}.",
    "chatActions.forwardFailedTo": "Chưa chuyển tiếp được tới {title}. {error}",
    "chatActions.forwardNoFiles": "Không gửi được tệp vào cuộc trò chuyện này",
    "chatActions.forwardLoading": "Đang tải danh sách cuộc trò chuyện.",
    "chatActions.forwardEmpty": "Chưa có cuộc trò chuyện nào bạn có thể gửi.",
    "chatActions.forwardNoMatch": "Không tìm thấy cuộc trò chuyện phù hợp.",
    "chatActions.forwardListError": "Không tải được danh sách cuộc trò chuyện.",
    "chatActions.forwardListForbidden":
      "Bạn không có quyền xem danh sách cuộc trò chuyện.",
    "chatActions.forwardMore": "Xem thêm cuộc trò chuyện",
    "chatActions.forwardErrorGeneric": "Không thể chuyển tiếp. Hãy thử lại.",
    "chatActions.forwardErrorForbidden":
      "Bạn không có quyền gửi vào cuộc trò chuyện này.",
    "chatActions.forwardErrorUnavailable":
      "Nội dung này không còn chuyển tiếp được tới đây.",
    "chatActions.forwardErrorFeatureOff":
      "Tính năng này đang tắt ở cuộc trò chuyện nhận.",
    "chatActions.forwardErrorRateLimited":
      "Bạn gửi quá nhanh. Hãy chờ một lát rồi thử lại.",
    "chatActions.askLavie": "Hỏi Lavie AI",
    "chatActions.copy": "Copy tin nhắn",
    "chatActions.pin": "Ghim tin nhắn",
    "chatActions.unpin": "Bỏ ghim tin nhắn",
    "chatActions.star": "Đánh dấu tin nhắn",
    "chatActions.unstar": "Bỏ đánh dấu tin nhắn",
    "chatActions.selectMany": "Chọn nhiều tin nhắn",
    "chatActions.details": "Xem chi tiết",
    "chatActions.deleteForMe": "Xóa chỉ ở phía tôi",
    "chatActions.pinned": "Đã ghim tin nhắn.",
    "chatActions.unpinned": "Đã bỏ ghim tin nhắn.",
    "chatActions.starred": "Đã đánh dấu tin nhắn.",
    "chatActions.unstarred": "Đã bỏ đánh dấu tin nhắn.",
    "chatActions.starredLabel": "Đã đánh dấu",
    "chatActions.hiddenNotice": "Đã xóa ở phía bạn {count} tin nhắn.",
    "chatActions.undo": "Hoàn tác",
    "chatActions.undone": "Đã khôi phục tin nhắn.",
    "chatActions.dismiss": "Đóng thông báo",
    "chatActions.jumpUnavailable":
      "Tin nhắn gốc chưa được tải hoặc không còn trong cuộc trò chuyện.",
    "chatActions.detailsTitle": "Chi tiết tin nhắn",
    "chatActions.detailsDescription": "Thông tin về tin nhắn của {name}.",
    "chatActions.detailsSender": "Người gửi",
    "chatActions.detailsSent": "Thời gian gửi",
    "chatActions.detailsEdited": "Chỉnh sửa lúc",
    "chatActions.detailsType": "Loại nội dung",
    "chatActions.detailsReaction": "Cảm xúc của bạn",
    "chatActions.detailsStatus": "Trạng thái",
    "chatActions.detailsNone": "Chưa có",
    "chatActions.detailsClose": "Đóng",
    "chatActions.typeText": "Văn bản",
    "chatActions.typeQuote": "Trả lời kèm trích dẫn",
    "chatActions.typePoll": "Bình chọn",
    "chatActions.typeContact": "Danh thiếp",
    "chatActions.typeInstantClass": "Lớp học tạm thời",
    "chatActions.typeSticker": "Sticker",
    "chatActions.typeAttachments": "Tệp đính kèm ({count})",
    "chatActions.statusPinned": "Đã ghim",
    "chatActions.statusStarred": "Đã đánh dấu",
    "chatActions.pinnedBanner": "Tin đã ghim",
    "chatActions.pinnedMessage": "Tin nhắn",
    "chatActions.pinnedPoll": "Bình chọn",
    "chatActions.pinnedJump": "Đi tới {kind} đã ghim của {name}",
    "chatActions.pinnedMore": "+{count} ghim",
    "chatActions.pinnedMoreLabel": "Xem thêm {count} mục đã ghim",
    "chatActions.pinnedOptions": "Tùy chọn tin đã ghim",
    "chatActions.openBoard": "Bảng tin",
    "chatActions.boardTitle": "Bảng tin",
    "chatActions.boardDescription":
      "Tin ghim và bình chọn chung của cuộc trò chuyện, cùng các tin bạn đã đánh dấu.",
    "chatActions.boardClose": "Quay lại cuộc trò chuyện",
    "chatActions.boardTabs": "Lọc Bảng tin chung",
    "chatActions.boardAll": "Tất cả",
    "chatActions.boardPinned": "Tin ghim",
    "chatActions.boardStarred": "Đánh dấu",
    "chatActions.boardPolls": "Bình chọn",
    "chatActions.boardEmptyAll": "Chưa có tin ghim hay bình chọn nào.",
    "chatActions.boardEmptyPinned": "Chưa có tin nhắn nào được ghim.",
    "chatActions.boardEmptyStarred": "Chưa có tin nhắn nào được đánh dấu.",
    "chatActions.boardEmptyPolls": "Chưa có bình chọn nào.",
    "chatActions.boardViewOriginal": "Xem tin nhắn gốc",
    "chatActions.boardUnpin": "Bỏ ghim",
    "chatActions.boardUnstar": "Bỏ đánh dấu",
    "chatActions.boardStarredError": "Không tải được tin đã đánh dấu.",
    "chatActions.boardMoreStarred": "Xem thêm tin đã đánh dấu",
    "chatActions.starError": "Không lưu được đánh dấu. Hãy thử lại.",
    "chatActions.hideError":
      "Không xóa được tin nhắn ở phía bạn. Tin vẫn hiển thị, hãy thử lại.",
    "chatActions.restoreError": "Không khôi phục được tin nhắn. Hãy thử lại.",
    "chatActions.marksRateLimited":
      "Bạn thao tác quá nhanh. Hãy đợi một chút rồi thử lại.",
    "chatActions.boardTime": "{date} lúc {time}",
    "chatActions.selectMessage": "Chọn tin nhắn của {name}: {excerpt}",
    "chatActions.selectionBar": "Thao tác với tin nhắn đã chọn",
    "chatActions.selected": "Đã chọn",
    "chatActions.selectedAnnounce": "Đã chọn {count} tin nhắn.",
    "chatActions.bulkCopy": "Sao chép",
    "chatActions.bulkStar": "Đánh dấu",
    "chatActions.bulkRecall": "Thu hồi",
    "chatActions.bulkDelete": "Xóa",
    "chatActions.bulkDeleteLabel": "Xóa ở phía tôi",
    "chatActions.bulkCancel": "Hủy",
    "chatActions.bulkCopied": "Đã sao chép {count} tin nhắn.",
    "chatActions.bulkStarred": "Đã đánh dấu {count} tin nhắn.",
    "chatActions.bulkRecallConfirm": "Thu hồi {count} tin nhắn với mọi người?",
    "chatActions.bulkRecalled": "Đã thu hồi {count} tin nhắn.",
    "chatActions.bulkRecallError":
      "Không thể thu hồi {count} tin nhắn. Hãy thử lại.",
    "chatActions.scrollLatest": "Về tin nhắn mới nhất",
    "chatActions.scrollLatestUnread":
      "Về tin nhắn mới nhất, {count} tin chưa đọc",
    "chatActions.pollPrefix": "[Bình chọn]",
    "chatActions.pollCreate": "Tạo bình chọn",
    "chatActions.pollDialogDescription":
      "Mọi người trong cuộc trò chuyện sẽ thấy bình chọn này.",
    "chatActions.pollQuestion": "Chủ đề bình chọn",
    "chatActions.pollQuestionPlaceholder": "Đặt câu hỏi bình chọn",
    "chatActions.pollCounter": "Đã nhập {count} trên {max} ký tự",
    "chatActions.pollOptions": "Các lựa chọn",
    "chatActions.pollOption": "Lựa chọn {index}",
    "chatActions.pollAddOption": "Thêm lựa chọn",
    "chatActions.pollRemoveOption": "Xóa lựa chọn {index}",
    "chatActions.pollSettings": "Thiết lập",
    "chatActions.pollMultiple": "Chọn nhiều phương án",
    "chatActions.pollSingle": "Chọn 1 phương án",
    "chatActions.pollPinToTop": "Ghim lên đầu trò chuyện",
    "chatActions.pollCancel": "Hủy",
    "chatActions.pollSubmitting": "Đang tạo bình chọn",
    "chatActions.pollCreated": "Đã tạo bình chọn.",
    "chatActions.pollQuestionRequired": "Nhập chủ đề bình chọn.",
    "chatActions.pollOptionsRequired":
      "Nhập ít nhất 2 lựa chọn khác nhau, không trùng lặp.",
    "chatActions.pollTooLong": "Nội dung bình chọn quá dài.",
    "chatActions.pollVoters": "{count} người bình chọn",
    "chatActions.pollVote": "Bình chọn",
    "chatActions.pollChangeVote": "Đổi lựa chọn",
    "chatActions.pollConfirm": "Xác nhận",
    "chatActions.pollCancelVote": "Hủy",
    "chatActions.pollVoted": "Đã ghi nhận bình chọn.",
    "chatActions.pollVoteWithdrawn": "Đã bỏ bình chọn.",
    "chatActions.pollOptionVotes": "{option}: {count} phiếu",
    "chatActions.pollOptionMine": "bạn đã chọn",
    "chatActions.pollVotesCount": "{count} phiếu",
    "chatActions.pollNoVotes": "Chưa có phiếu bầu nào.",
    "chatActions.pollVotedList": "Phương án đã được bầu",
    "chatActions.pollCardLabel": "Bình chọn: {question}",
    "chatActions.pollChooseLegend": "Chọn phương án cho: {question}",
    "chatActions.pollHideVoters": "Ẩn người bình chọn",
    "chatActions.pollHideVotersNote":
      "Không ai, kể cả giáo viên, xem được ai đã chọn gì. Không thể thay đổi sau khi tạo.",
    "chatActions.pollHideResults": "Ẩn kết quả khi chưa bình chọn",
    "chatActions.pollAllowMemberOptions": "Có thể thêm phương án",
    "chatActions.pollDeadline": "Đặt thời hạn",
    "chatActions.pollDeadlineChoices": "Thời hạn bình chọn",
    "chatActions.pollDeadline15m": "15 phút",
    "chatActions.pollDeadline1h": "1 giờ",
    "chatActions.pollDeadline1d": "1 ngày",
    "chatActions.pollDeadline7d": "7 ngày",
    "chatActions.pollDeadlineCustom": "Ngày giờ cụ thể",
    "chatActions.pollDeadlineCustomLabel": "Kết thúc lúc",
    "chatActions.pollDeadlineRange": "Từ 5 phút đến 30 ngày kể từ bây giờ.",
    "chatActions.pollDeadlineTooSoon":
      "Thời hạn phải cách bây giờ ít nhất 5 phút.",
    "chatActions.pollDeadlineTooLate": "Thời hạn dài nhất là 30 ngày.",
    "chatActions.pollDeadlineInvalid": "Chọn ngày giờ kết thúc bình chọn.",
    "chatActions.pollPinLimit":
      "Đã đủ 10 tin ghim — bỏ ghim một tin rồi thử lại, hoặc tắt Ghim.",
    "chatActions.pollPinForbidden":
      "Bạn không có quyền ghim ở đây — hãy tắt Ghim rồi thử lại.",
    "chatActions.pollCreateForbidden":
      "Bạn không thể tạo bình chọn trong cuộc trò chuyện này.",
    "chatActions.pollAnonymous": "Bình chọn ẩn danh",
    "chatActions.pollModeratorsOnly": "Chỉ giáo viên xem người bình chọn",
    "chatActions.pollClosed": "Đã khóa",
    "chatActions.pollEndsIn": "Kết thúc sau {time}",
    "chatActions.pollRemainingDays": "{days} ngày {hours} giờ",
    "chatActions.pollRemainingHours": "{hours} giờ {minutes} phút",
    "chatActions.pollRemainingClock": "{minutes}:{seconds}",
    "chatActions.pollResultsHidden": "Bình chọn để xem kết quả",
    "chatActions.pollWithdraw": "Rút bình chọn",
    "chatActions.pollWithdrawHint": "Xác nhận để rút bình chọn của bạn.",
    "chatActions.pollVoting": "Đang gửi…",
    "chatActions.pollAddMemberOption": "Thêm phương án",
    "chatActions.pollNewOption": "Phương án mới",
    "chatActions.pollAddOptionSubmit": "Thêm",
    "chatActions.pollAddingOption": "Đang thêm…",
    "chatActions.pollOptionAdded": "Đã thêm phương án.",
    "chatActions.pollOptionDuplicate": "Phương án này đã có trong bình chọn.",
    "chatActions.pollOptionLimit": "Bình chọn đã đủ 10 phương án.",
    "chatActions.pollOptionsLocked": "Bình chọn này không cho thêm phương án.",
    "chatActions.pollClose": "Khóa bình chọn",
    "chatActions.pollCloseConfirm":
      "Khóa bình chọn này? Sau khi khóa sẽ không mở lại được.",
    "chatActions.pollClosing": "Đang khóa…",
    "chatActions.pollClosedFeedback": "Đã khóa bình chọn.",
    "chatActions.pollCloseForbidden": "Bạn không thể khóa bình chọn này.",
    "chatActions.pollClosedError": "Bình chọn đã khóa.",
    "chatActions.pollVoteForbidden": "Bạn không thể bình chọn ở đây lúc này.",
    "chatActions.pollUnavailable":
      "Bình chọn này không còn trong cuộc trò chuyện.",
    "chatActions.pollRateLimited":
      "Bạn thao tác quá nhanh. Hãy chờ một lát rồi thử lại.",
    "chatActions.pollActionFailed": "Chưa thực hiện được. Hãy thử lại.",
    "chatActions.pollLegacyNote": "Bình chọn cũ — không còn nhận phiếu",
    "chatActions.pollVotersTitle": "Người bình chọn",
    "chatActions.pollVotersTabs": "Lọc theo phương án",
    "chatActions.pollVotersAll": "Tất cả",
    "chatActions.pollVotersTabAll": "Tất cả, {count} người",
    "chatActions.pollVotersTabOption": "{option}, {count} phiếu",
    "chatActions.pollVotersYou": "Bạn",
    "chatActions.pollVotersFormer": "Thành viên cũ",
    "chatActions.pollVotersChoices": "Đã chọn: {options}",
    "chatActions.pollVotersLoading": "Đang tải danh sách…",
    "chatActions.pollVotersEmpty": "Chưa có ai chọn phương án này.",
    "chatActions.pollVotersEmptyAll": "Chưa có ai bình chọn.",
    "chatActions.pollVotersError": "Không tải được danh sách người bình chọn.",
    "chatActions.pollVotersForbidden":
      "Bạn không xem được danh sách người bình chọn này.",
    "chatActions.pollVotersRetry": "Thử lại",
    "chatActions.pollVotersMore": "Xem thêm",
    "chatActions.pollVotersAnonymous":
      "Bình chọn ẩn danh — không ai, kể cả giáo viên, xem được ai đã chọn gì.",
    "chatActions.pollVotersModerators":
      "Chỉ giáo viên xem được tên người bình chọn.",
    "chatActions.pollVotersVoteFirst": "Bình chọn để xem ai đã chọn gì.",
    "chatActions.pollVotersCounts": "Số phiếu theo phương án",
    "chatActions.unpinFrom": "Bỏ ghim tin của {name}",
    "chatActions.pinLimitReached":
      "Đã đủ 10 tin ghim — bỏ ghim một tin để ghim tin mới.",
    "chatActions.pinForbidden": "Bạn không có quyền ghim tin nhắn ở đây.",
    "chatActions.pinUnavailable": "Tin nhắn này không còn ghim được.",
    "chatActions.pinFailed": "Không ghim được tin nhắn. Hãy thử lại.",
    "chatActions.unpinFailed": "Không bỏ ghim được. Hãy thử lại.",
    "chatActions.boardSharedTitle": "Bảng tin chung",
    "chatActions.boardSharedNote": "Mọi thành viên đều thấy",
    "chatActions.boardPrivateTitle": "Đánh dấu của tôi",
    "chatActions.boardPrivateNote": "Chỉ mình bạn thấy",
    "chatActions.boardStarredToggle": "Đánh dấu của tôi, {count} tin",
    "chatActions.boardPinnedBy": "Ghim bởi {name}",
    "chatActions.boardLoading": "Đang tải…",
    "chatActions.boardSharedError": "Không tải được Bảng tin chung.",
    "chatActions.boardForbidden":
      "Bạn không còn quyền xem nội dung này của cuộc trò chuyện.",
    "chatActions.boardRetry": "Thử lại",
    "chatActions.boardMorePolls": "Xem thêm bình chọn",
    "chatActions.boardMemberPins": "Cho phép học sinh ghim tin nhắn",
    "chatActions.boardMemberPinsNote":
      "Thành viên đăng được tin trong lớp có thể ghim và bỏ ghim",
    "chatActions.boardMemberPinsOn": "Đã cho phép học sinh ghim tin nhắn.",
    "chatActions.boardMemberPinsOff":
      "Đã tắt quyền ghim tin nhắn của học sinh.",
    "chatActions.boardMemberPinsError":
      "Không cập nhật được quyền ghim. Hãy thử lại.",
    "chatActions.boardMemberPinsForbidden":
      "Bạn không có quyền đổi thiết lập này của lớp.",
    "chatActions.boardMemberPinsReadOnly":
      "Lớp đã lưu trữ nên không đổi được thiết lập này.",
    "chatActions.bulkForward": "Chuyển tiếp",
    "chatActions.bulkForwardLimit":
      "Chỉ chuyển tiếp tối đa {count} tin nhắn mỗi lần",
    "chatActions.forwardBatchLabel": "Chuyển tiếp {count} tin nhắn",
    "chatActions.forwardBatchMore": "+{count} tin nhắn khác",
    "chatActions.forwardSkipped":
      "Đã bỏ qua {count} tin không chuyển tiếp được (bình chọn, lớp học tức thì hoặc thẻ không còn dùng được).",
    "chatActions.forwardNote": "Lời nhắn kèm theo",
    "chatActions.forwardNotePlaceholder": "Thêm lời nhắn (không bắt buộc)",
    "chatActions.forwardNoteCounter": "{count} trên {max} ký tự",
    "chatActions.forwardProgress": "Đang gửi {done}/{total}",
    "chatActions.forwardPartial": "Đã gửi {done}/{total}.",
    "chatActions.forwardSentManyTo":
      "Đã chuyển tiếp {count} tin nhắn tới {title}.",
    "chatActions.pollRecreate": "Tạo lại bình chọn",
    "chatActions.pollRecreateTitle": "Tạo lại bình chọn",
    "chatActions.unseenReactionsJump":
      "Xem cảm xúc mới trên {count} tin nhắn của bạn",
    "chatActions.unseenReactionsError":
      "Chưa ghi nhận được là bạn đã xem cảm xúc. Hãy thử lại.",
    "conversations.attach": "Đính kèm tệp hoặc ảnh",
    "conversations.attachUploading": "Đang tải lên",
    "conversations.attachFailed": "Tải lên thất bại",
    "conversations.attachRemove": "Gỡ {name}",
    "conversations.attachRetry": "Tải lên lại {name}",
    "conversations.attachTooMany": "Mỗi tin nhắn có tối đa {count} tệp.",
    "conversations.attachTypeRejected":
      "{name} không phải định dạng được hỗ trợ.",
    "conversations.attachSizeRejected": "{name} vượt quá dung lượng cho phép.",
    "conversations.attachWaiting": "Hãy chờ tệp tải lên xong rồi gửi.",
    "conversations.openMaterialsTool": "Mở kho tài liệu lớp",
    "conversations.sendFile": "Gửi tệp",
    "conversations.sendFromDevice": "Gửi từ máy",
    "conversations.dropFiles": "Thả tệp vào đây để đính kèm",
    "conversations.screenshot": "Chụp màn hình ({shortcut})",
    "conversations.screenshotNow": "Chụp màn hình",
    "conversations.screenshotNowHint":
      "Chọn màn hình, cửa sổ hoặc thẻ cần chụp",
    "conversations.screenshotDelayed": "Chụp sau {seconds} giây",
    "conversations.screenshotDelayedHint":
      "Không gồm thẻ TutorHub · có thời gian để chuyển sang cửa sổ cần chụp",
    "conversations.screenshotCountdown":
      "Sẽ chụp sau {seconds} giây. Hãy chuyển sang cửa sổ cần chụp.",
    "conversations.screenshotCancel": "Huỷ",
    "conversations.screenshotCancelled": "Đã huỷ chụp màn hình.",
    "conversations.screenshotFailed":
      "Không chụp được màn hình. Hãy thử lại hoặc dán ảnh bằng Ctrl+V.",
    "conversations.screenshotRetry": "Thử lại",
    "conversations.screenshotDismiss": "Đóng thông báo",
    "conversations.screenshotEditorTitle": "Cắt ảnh chụp màn hình",
    "conversations.screenshotClose": "Đóng",
    "conversations.screenshotEditorHint":
      "Kéo để chọn vùng giữ lại. Phím mũi tên để di chuyển, Shift + mũi tên để đổi cỡ, Enter để dùng ảnh.",
    "conversations.screenshotSelection":
      "Vùng chọn {width} × {height} px tại {x}, {y}",
    "conversations.screenshotSelectionRole": "vùng chọn",
    "conversations.screenshotSize": "{width} × {height} px",
    "conversations.screenshotSelectAll": "Chọn toàn bộ",
    "conversations.screenshotRetake": "Chụp lại",
    "conversations.screenshotUse": "Dùng ảnh",
    "conversations.screenshotExporting": "Đang xử lý ảnh",
    "conversations.screenshotExportFailed":
      "Không xử lý được ảnh. Hãy chọn vùng nhỏ hơn hoặc chụp lại.",
    "conversations.contactCard": "Gửi danh thiếp",
    "conversations.contactCardDialogTitle": "Gửi danh thiếp",
    "conversations.contactCardDialogDescription":
      "Chọn một người để chia sẻ. Người nhận chỉ thấy tên và có thể nhắn tin; email và số điện thoại không được chia sẻ.",
    "conversations.contactCardSearch": "Tìm liên hệ",
    "conversations.contactCardYou": "Bạn",
    "conversations.contactCardYouSuffix": "(bạn)",
    "conversations.contactCardSend": "Gửi danh thiếp",
    "conversations.contactCardSending": "Đang gửi",
    "conversations.contactCardLoading": "Đang tải danh sách liên hệ",
    "conversations.contactCardNoMatch": "Không tìm thấy liên hệ phù hợp.",
    "conversations.contactCardListError": "Không tải được danh sách liên hệ.",
    "conversations.contactCardRetry": "Thử lại",
    "conversations.contactCardMore": "Xem thêm liên hệ",
    "conversations.contactCardHint":
      "Danh sách gồm bạn và những người đã nhắn tin riêng với bạn.",
    "conversations.contactCardPreviewLabel": "Xem trước",
    "conversations.contactCardEyebrow": "Danh thiếp",
    "conversations.contactCardLabel": "Danh thiếp của {name}",
    "conversations.contactCardMessage": "Nhắn tin",
    "conversations.contactCardOpening": "Đang mở",
    "conversations.contactCardUnavailable": "Người dùng không còn khả dụng",
    "conversations.contactCardPreview": "[Danh thiếp] {name}",
    "conversations.cardErrorUnavailable":
      "Không thể chia sẻ hoặc mở thẻ này nữa.",
    "conversations.cardErrorForbidden":
      "Bạn không có quyền thực hiện thao tác này.",
    "conversations.cardErrorFeatureOff":
      "Tính năng này đang tắt trong không gian làm việc.",
    "conversations.cardErrorGeneric": "Đã có lỗi. Hãy thử lại.",
    "conversations.instantClass": "Lớp học tạm thời",
    "conversations.instantClassDialogTitle": "Lớp học tạm thời {minutes} phút",
    "conversations.instantClassDialogDescription":
      "Mọi người trong cuộc trò chuyện được mời vào lớp; bạn duyệt người vào ở sảnh chờ.",
    "conversations.instantClassTitleLabel": "Tên lớp",
    "conversations.instantClassTitleClear": "Xoá tên lớp",
    "conversations.instantClassDefaultTitle": "Lớp học tạm thời {minutes} phút",
    "conversations.instantClassDuration": "Thời lượng",
    "conversations.instantClassMinutes": "{minutes} phút",
    "conversations.instantClassTitleRequired":
      "Nhập tên lớp (tối đa 200 ký tự).",
    "conversations.instantClassCreate": "Tạo",
    "conversations.instantClassCreating": "Đang tạo lớp",
    "conversations.instantClassCancel": "Huỷ",
    "conversations.instantClassCreated": "Tạo lớp học thành công.",
    "conversations.instantClassEyebrow": "Lớp học tạm thời",
    "conversations.instantClassLabel": "Lớp học tạm thời {title}",
    "conversations.instantClassCountdown": "Đếm ngược",
    "conversations.instantClassStatus": "Trạng thái",
    "conversations.instantClassScheduled": "Chờ chủ lớp mở",
    "conversations.instantClassOpen": "Đang diễn ra",
    "conversations.instantClassEnded": "Đã kết thúc",
    "conversations.instantClassCancelled": "Đã huỷ",
    "conversations.instantClassTimeUp": "Đã hết giờ",
    "conversations.instantClassJoin": "Vào lớp",
    "conversations.instantClassNotInvited":
      "Bạn chưa có trong danh sách lớp này.",
    "conversations.instantClassClosedNote": "Lớp đã kết thúc.",
    "conversations.instantClassEndedAnnouncement":
      "Lớp học tạm thời đã hết giờ.",
    "conversations.instantClassMinutesLeft":
      "Lớp học tạm thời còn {minutes} phút.",
    "conversations.instantClassPreview": "[Lớp học tạm thời] {title}",
    "conversations.stickerPreview": "[Sticker] {label}",
    "conversations.stickerUnavailable": "Sticker không còn khả dụng",
    "conversations.stickerSendFailed": "Chưa gửi được sticker {label}.",
    "conversations.stickerSent": "Đã gửi sticker {label}",
    "conversations.composerLocked": "Không thể gửi tin nhắn mới",
    "conversations.welcomeClassTitle": "Lớp học mới bắt đầu từ đây",
    "conversations.welcomeMembersTitle": "Thêm thành viên",
    "conversations.welcomeMembersDescription":
      "Chia sẻ lớp học, mời học viên tham gia",
    "conversations.welcomeSessionsTitle": "Quản lý buổi học & tài liệu",
    "conversations.welcomeSessionsDescription":
      "Lên lịch buổi học hoặc tải giáo án cho lớp",
    "conversations.welcomeDirectDescription":
      "Gửi lời chào để bắt đầu cuộc trò chuyện.",
    "conversations.welcomeRoomDescription":
      "Tin nhắn của phòng học được lưu lại tại đây.",
    "nav.tasks": "Nhiệm vụ",
    "nav.drive": "Tài liệu",
    "nav.workspace": "Workspace",
    "nav.settings": "Thiết lập",
    "nav.notifications": "Thông báo",
    "notificationBell.open": "Mở trung tâm thông báo",
    "notificationBell.openUnread": "Mở trung tâm thông báo, {count} chưa đọc",
    "notificationBell.openUnreadCapped":
      "Mở trung tâm thông báo, ít nhất {count} chưa đọc",
    "notificationBell.unreadChanged": "Bạn có {count} thông báo chưa đọc",
    "notificationBell.unreadChangedCapped":
      "Bạn có ít nhất {count} thông báo chưa đọc",
    "notifications.kicker": "Trung tâm hoạt động",
    "notifications.title": "Thông báo",
    "notifications.description":
      "Theo dõi các cập nhật trong workspace đang hoạt động.",
    "notifications.preferencesAction": "Tùy chọn thông báo",
    "notifications.refresh": "Làm mới",
    "notifications.refreshing": "Đang làm mới...",
    "notifications.filterLabel": "Bộ lọc thông báo",
    "notifications.filterAll": "Tất cả",
    "notifications.filterUnread": "Chưa đọc",
    "notifications.loading": "Đang tải thông báo",
    "notifications.loadedCount": "Đã tải {count} thông báo",
    "notifications.emptyTitle": "Chưa có thông báo",
    "notifications.emptyDescription":
      "Thông báo mới trong workspace sẽ xuất hiện tại đây.",
    "notifications.unreadEmptyTitle": "Bạn đã đọc hết thông báo",
    "notifications.unreadEmptyDescription":
      "Không còn thông báo chưa đọc trong workspace này.",
    "notifications.errorTitle": "Chưa thể tải thông báo",
    "notifications.errorDescription":
      "Kết nối tới dịch vụ thông báo tạm thời chưa sẵn sàng.",
    "notifications.capabilitiesErrorTitle":
      "Chưa thể kiểm tra trạng thái thông báo",
    "notifications.capabilitiesErrorDescription":
      "Không thể tải cấu hình tính năng của workspace. Hãy thử lại.",
    "availabilityPolls.capabilitiesErrorTitle":
      "Chưa thể kiểm tra trạng thái khảo sát thời gian",
    "availabilityPolls.capabilitiesErrorDescription":
      "Không thể tải cấu hình tính năng của workspace. Hãy thử lại.",
    "notifications.forbiddenTitle": "Chưa thể mở trung tâm thông báo",
    "notifications.forbiddenDescription":
      "Tính năng chưa được bật hoặc phiên hiện tại không có quyền truy cập.",
    "notifications.refreshError":
      "Không thể làm mới. Danh sách đã tải vẫn được giữ lại.",
    "notifications.markRead": "Đánh dấu đã đọc",
    "notifications.markingRead": "Đang cập nhật...",
    "notifications.markAllRead": "Đánh dấu tất cả đã đọc",
    "notifications.markingAllRead": "Đang cập nhật...",
    "notifications.markError":
      "Không thể cập nhật trạng thái đọc. Hãy thử lại.",
    "notifications.loadMore": "Tải thêm thông báo",
    "notifications.loadingMore": "Đang tải thêm...",
    "notifications.loadMoreError":
      "Không thể tải trang tiếp theo. Danh sách hiện tại vẫn được giữ lại.",
    "notifications.openTarget": "Mở nội dung liên quan",
    "notifications.noTarget": "Không có liên kết đính kèm",
    "notifications.unread": "Chưa đọc",
    "notifications.read": "Đã đọc",
    "notifications.template.classFallback": "lớp học",
    "notifications.template.sessionScheduledTitle": "Lịch học mới",
    "notifications.template.sessionScheduledBody":
      "{className} có lịch học mới {startsAt}.",
    "notifications.template.sessionUpdatedTitle": "Lịch học đã thay đổi",
    "notifications.template.sessionUpdatedBody":
      "Lịch học của {className} đã được cập nhật {startsAt}.",
    "notifications.template.sessionCancelledTitle": "Lịch học đã hủy",
    "notifications.template.sessionCancelledBody":
      "Một lịch học của {className} đã được hủy.",
    "notifications.template.sessionReminderTitle": "Sắp đến giờ học",
    "notifications.template.sessionReminderBody":
      "Lịch học của {className} sẽ bắt đầu {startsAt}.",
    "notifications.template.unknownTitle": "Cập nhật mới",
    "notifications.template.unknownBody":
      "Workspace của bạn vừa có một cập nhật mới.",
    "notificationPreferences.back": "← Quay lại thông báo",
    "notificationPreferences.kicker": "Tùy chọn cá nhân",
    "notificationPreferences.title": "Tùy chọn thông báo",
    "notificationPreferences.description":
      "Điều chỉnh kênh nhận, nhắc lịch và giờ yên lặng trong workspace này.",
    "notificationPreferences.loading": "Đang tải tùy chọn thông báo",
    "notificationPreferences.errorTitle": "Chưa thể tải tùy chọn",
    "notificationPreferences.errorDescription":
      "Tùy chọn thông báo tạm thời chưa sẵn sàng.",
    "notificationPreferences.inAppLabel": "Thông báo trong ứng dụng",
    "notificationPreferences.inAppHint":
      "Hiển thị cập nhật trong trung tâm thông báo TutorHub.",
    "notificationPreferences.emailLabel": "Thông báo qua email",
    "notificationPreferences.emailHint":
      "Tùy chọn này được áp dụng khi email được kích hoạt ở P3-05A.",
    "notificationPreferences.reminderLabel": "Nhắc trước lịch học",
    "notificationPreferences.reminderHint":
      "Lưu khoảng thời gian nhắc mặc định; lịch nhắc sẽ được gửi khi delivery P3-05A được kích hoạt.",
    "notificationPreferences.reminderMinutes": "Trước {count} phút",
    "notificationPreferences.reminderDay": "Trước 1 ngày",
    "notificationPreferences.quietHoursLabel": "Bật giờ yên lặng",
    "notificationPreferences.quietHoursHint":
      "Lưu khung giờ yên lặng; cơ chế giữ thông báo sẽ được áp dụng khi delivery P3-05A được kích hoạt.",
    "notificationPreferences.quietStartLabel": "Bắt đầu",
    "notificationPreferences.quietEndLabel": "Kết thúc",
    "notificationPreferences.timezone": "Múi giờ: {timezone}",
    "notificationPreferences.quietRangeError":
      "Giờ bắt đầu và kết thúc phải khác nhau.",
    "notificationPreferences.save": "Lưu tùy chọn",
    "notificationPreferences.saving": "Đang lưu...",
    "notificationPreferences.saved": "Đã lưu tùy chọn thông báo.",
    "notificationPreferences.saveError":
      "Không thể lưu tùy chọn thông báo. Hãy thử lại.",
    "notificationPreferences.conflict":
      "Tùy chọn đã thay đổi ở nơi khác. Hãy tải bản mới nhất.",
    "notificationPreferences.reload": "Tải bản mới nhất",
    "profile.kicker": "Tài khoản cá nhân",
    "profile.title": "Hồ sơ và danh tính",
    "profile.description":
      "Quản lý thông tin hiển thị và các phương thức đăng nhập được liên kết với tài khoản TutorHub.",
    "profile.loading": "Đang tải hồ sơ cá nhân",
    "profile.loadError": "Không thể tải hồ sơ cá nhân. Hãy thử lại.",
    "profile.loadErrorTitle": "Chưa thể mở hồ sơ",
    "profile.detailsTitle": "Thông tin hồ sơ",
    "profile.detailsDescription":
      "Tên hiển thị và múi giờ được dùng nhất quán trong lớp học, lịch và thông báo.",
    "profile.displayNameLabel": "Tên hiển thị",
    "profile.displayNameHint": "Tối đa 120 ký tự Unicode.",
    "profile.displayNameRequired": "Hãy nhập tên hiển thị.",
    "profile.displayNameTooLong": "Tên hiển thị không được vượt quá 120 ký tự.",
    "profile.localeLabel": "Ngôn ngữ ưu tiên",
    "profile.localeVietnamese": "Tiếng Việt",
    "profile.localeEnglish": "English",
    "profile.timezoneLabel": "Múi giờ",
    "profile.timezoneHint": "Dùng tên múi giờ IANA, ví dụ Asia/Ho_Chi_Minh.",
    "profile.timezoneRequired": "Hãy nhập múi giờ.",
    "profile.timezoneInvalid": "Múi giờ chưa đúng định dạng IANA.",
    "profile.avatarTitle": "Ảnh đại diện",
    "profile.avatarDescription":
      "Ảnh được lưu trong kho đối tượng; Core API chỉ lưu khóa tham chiếu, không lưu dữ liệu ảnh.",
    "profile.avatarPresent": "Đã có ảnh đại diện",
    "profile.avatarEmpty": "Chưa có ảnh đại diện",
    "profile.avatarRemove": "Gỡ ảnh",
    "profile.save": "Lưu thay đổi",
    "profile.saving": "Đang lưu...",
    "profile.saved": "Đã cập nhật hồ sơ.",
    "profile.saveError":
      "Không thể cập nhật hồ sơ. Hãy kiểm tra dữ liệu rồi thử lại.",
    "profile.reauthRequired":
      "Phiên xác thực không còn đủ mới cho thao tác bảo mật này.",
    "profile.identityTitle": "Danh tính đăng nhập",
    "profile.identityDescription":
      "Liên kết thêm nhà cung cấp danh tính hoặc thu hồi phương thức không còn sử dụng.",
    "profile.identityLink": "Liên kết danh tính",
    "profile.identityLinking": "Đang chuẩn bị liên kết...",
    "profile.identityLoading": "Đang tải danh tính liên kết",
    "profile.identityLoadError": "Không thể tải danh sách danh tính.",
    "profile.identityLoadErrorTitle": "Chưa thể tải danh tính",
    "profile.identityEmpty": "Chưa có danh tính liên kết",
    "profile.identityEmptyDescription":
      "Liên kết một nhà cung cấp danh tính để bảo vệ quyền truy cập tài khoản.",
    "profile.identityVerified": "Đã xác minh",
    "profile.identityUnverified": "Chưa xác minh",
    "profile.identityLastUsed": "Dùng gần nhất {date}",
    "profile.identityUnlink": "Hủy liên kết",
    "profile.identityUnlinking": "Đang hủy liên kết...",
    "profile.identityLastProtected":
      "Không thể hủy phương thức đăng nhập cuối cùng.",
    "profile.identityUnlinked": "Đã hủy liên kết danh tính.",
    "profile.identityLinkGoogle": "Liên kết Google",
    "profile.identityLinkMicrosoft": "Liên kết Microsoft",
    "profile.identityLinked": "Đã liên kết danh tính đăng nhập.",
    "profile.identityProviderFacebook": "Facebook",
    "profile.identityProviderGoogle": "Google",
    "profile.identityProviderMicrosoft": "Microsoft",
    "profile.identityEmailUnverifiedTitle": "Chưa liên kết được danh tính",
    "profile.identityEmailUnverified":
      "Nhà cung cấp chưa xác nhận email của tài khoản bạn chọn, nên TutorHub chưa liên kết tài khoản đó.",
    "profile.identityEmailUnverifiedMicrosoft":
      "Với tài khoản Microsoft: hãy đăng xuất, chọn “Đăng nhập bằng Microsoft”, rồi xác minh email bằng mã một lần (OTP). Nếu email đó thuộc tài khoản này, TutorHub sẽ đề nghị liên kết sau khi bạn đăng nhập lại.",
    "profile.identityEmailUnverifiedOther":
      "Với nhà cung cấp khác, hãy xác minh email tại nhà cung cấp rồi thử liên kết lại.",
    "profile.identityEmailUnverifiedSignOut": "Đăng xuất",
    "profile.identityActionError":
      "Không thể hoàn tất thao tác với danh tính. Hãy thử lại.",
    "profile.passwordTitle": "Mật khẩu",
    "profile.passwordDescription":
      "Dùng mật khẩu để đăng nhập trực tiếp bằng email. Khi đặt hoặc đổi mật khẩu, các phiên đăng nhập trên thiết bị khác sẽ bị đăng xuất.",
    "profile.passwordLoading": "Đang tải trạng thái mật khẩu",
    "profile.passwordLoadError":
      "Không thể tải trạng thái mật khẩu. Hãy thử lại.",
    "profile.passwordLoadErrorTitle": "Chưa thể tải mật khẩu",
    "profile.passwordForbiddenTitle": "Không thể quản lý mật khẩu",
    "profile.passwordForbidden":
      "Phiên hiện tại không được phép quản lý mật khẩu. Hãy đăng nhập lại rồi thử lại.",
    "profile.passwordSet": "Đã có mật khẩu",
    "profile.passwordNotSet": "Chưa đặt mật khẩu",
    "profile.passwordNotSetDescription":
      "Tài khoản hiện chưa có mật khẩu. Đặt mật khẩu để có thêm cách đăng nhập bằng email.",
    "profile.passwordUpdatedAt": "Đổi lần gần nhất {date}",
    "profile.passwordDisabled":
      "Đăng nhập bằng mật khẩu đang tắt trên hệ thống này nên chưa thể đặt hoặc đổi mật khẩu. Hãy liên hệ quản trị viên nếu cần.",
    "profile.passwordFormSetTitle": "Đặt mật khẩu",
    "profile.passwordFormChangeTitle": "Đổi mật khẩu",
    "profile.passwordCurrentLabel": "Mật khẩu hiện tại",
    "profile.passwordNewLabel": "Mật khẩu mới",
    "profile.passwordConfirmLabel": "Nhập lại mật khẩu mới",
    "profile.passwordNewHint":
      "Tối thiểu {min} ký tự; tránh mật khẩu phổ biến hoặc từng bị lộ.",
    "profile.passwordCurrentRequired": "Hãy nhập mật khẩu hiện tại.",
    "profile.passwordTooShort": "Mật khẩu mới cần có ít nhất {min} ký tự.",
    "profile.passwordMismatch": "Mật khẩu nhập lại không khớp.",
    "profile.passwordSubmitSet": "Đặt mật khẩu",
    "profile.passwordSubmitChange": "Đổi mật khẩu",
    "profile.passwordSaving": "Đang lưu mật khẩu...",
    "profile.passwordSubmitWait": "{label} ({seconds}s)",
    "profile.passwordSetDone":
      "Đã đặt mật khẩu. Các phiên đăng nhập khác đã bị đăng xuất.",
    "profile.passwordChangedDone":
      "Đã đổi mật khẩu. Các phiên đăng nhập khác đã bị đăng xuất.",
    "profile.passwordReauthRequired":
      "Để bảo vệ tài khoản, hãy xác nhận đó là bạn trước khi đặt hoặc đổi mật khẩu (cần xác thực trong vòng 10 phút gần nhất).",
    "profile.passwordVerifiedEmailRequired":
      "Cần xác minh email của tài khoản trước khi đặt mật khẩu. Hãy đăng nhập bằng mã gửi tới email rồi thử lại.",
    "profile.passwordInvalidCurrent": "Mật khẩu hiện tại không đúng.",
    "profile.passwordUnchanged": "Mật khẩu mới phải khác mật khẩu hiện tại.",
    "profile.passwordPolicy":
      "Mật khẩu chưa đạt chuẩn an toàn hoặc nằm trong danh sách mật khẩu phổ biến/bị lộ. Hãy chọn mật khẩu mạnh hơn.",
    "profile.passwordRateLimited":
      "Bạn đã thử quá nhiều lần. Hãy chờ một lát rồi thử lại.",
    "profile.passwordRateLimitedWait":
      "Bạn đã thử quá nhiều lần. Hãy thử lại sau {seconds} giây.",
    "profile.passwordBusy": "Hệ thống đang bận. Hãy thử lại sau giây lát.",
    "profile.passwordBusyWait":
      "Hệ thống đang bận. Hãy thử lại sau {seconds} giây.",
    "profile.passwordNetworkError":
      "Không kết nối được tới TutorHub. Hãy kiểm tra mạng rồi thử lại.",
    "profile.passwordSaveError": "Không thể lưu mật khẩu. Hãy thử lại.",
    "profile.identityReauthRequired":
      "Cần xác nhận danh tính trong 10 phút gần nhất trước khi liên kết hoặc hủy liên kết danh tính.",
    "stepUp.open": "Xác nhận đó là bạn",
    "stepUp.title": "Xác nhận đó là bạn",
    "stepUp.description":
      "Thao tác này cần bạn xác nhận danh tính trong 10 phút gần nhất. Sau khi xác nhận, TutorHub sẽ tiếp tục thao tác đang dở.",
    "stepUp.closeLabel": "Đóng hộp thoại xác nhận",
    "stepUp.cancel": "Hủy",
    "stepUp.loading": "Đang tải cách xác nhận",
    "stepUp.loadErrorTitle": "Chưa thể tải cách xác nhận",
    "stepUp.loadError":
      "Không thể tải các phương thức xác nhận danh tính. Hãy thử lại.",
    "stepUp.methodGroup": "Cách xác nhận",
    "stepUp.methodPassword": "Mật khẩu",
    "stepUp.methodEmailCode": "Mã gửi qua email",
    "stepUp.passwordLabel": "Mật khẩu hiện tại",
    "stepUp.passwordRequired": "Hãy nhập mật khẩu.",
    "stepUp.passwordInvalid":
      "Mật khẩu không đúng hoặc đang tạm bị khóa. Hãy thử lại.",
    "stepUp.emailCodeIntro":
      "TutorHub sẽ gửi mã 6 chữ số tới email đã xác minh của tài khoản.",
    "stepUp.sendCode": "Gửi mã",
    "stepUp.resendCode": "Gửi lại mã",
    "stepUp.sendingCode": "Đang gửi mã...",
    "stepUp.codeWait": "{label} ({seconds}s)",
    "stepUp.codeSent":
      "Đã gửi mã tới email của bạn. Mã có hiệu lực trong {minutes} phút; có thể gửi lại sau {seconds} giây.",
    "stepUp.codeExpired": "Mã đã hết hạn. Hãy gửi mã mới.",
    "stepUp.codeLabel": "Mã xác nhận",
    "stepUp.codeHint": "Gồm 6 chữ số.",
    "stepUp.codeRequired": "Hãy gửi mã trước khi xác nhận.",
    "stepUp.codeFormat": "Hãy nhập đúng mã gồm 6 chữ số.",
    "stepUp.codeInvalid":
      "Mã không đúng hoặc đã hết hạn. Hãy kiểm tra lại hoặc gửi mã mới.",
    "stepUp.submit": "Xác nhận",
    "stepUp.submitting": "Đang xác nhận...",
    "stepUp.submitWait": "{label} ({seconds}s)",
    "stepUp.rateLimited":
      "Bạn đã thử quá nhiều lần. Hãy thử lại sau {seconds} giây.",
    "stepUp.rateLimitedNoWait":
      "Bạn đã thử quá nhiều lần. Hãy chờ một lát rồi thử lại.",
    "stepUp.busy": "Hệ thống đang bận. Hãy thử lại sau {seconds} giây.",
    "stepUp.busyNoWait":
      "Hệ thống đang bận hoặc tính năng tạm thời không khả dụng. Hãy thử lại sau.",
    "stepUp.conflict":
      "Phiên đăng nhập vừa thay đổi (ví dụ ở một tab khác). Hãy làm mới phiên rồi thử lại.",
    "stepUp.refreshSession": "Làm mới phiên",
    "stepUp.refreshingSession": "Đang làm mới...",
    "stepUp.sessionExpired": "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.",
    "stepUp.network":
      "Không kết nối được tới TutorHub. Hãy kiểm tra mạng rồi thử lại.",
    "stepUp.generic": "Chưa thể xác nhận danh tính lúc này. Hãy thử lại.",
    "stepUp.fallbackDescription":
      "Để bảo vệ tài khoản, hãy đăng nhập lại rồi thực hiện lại thao tác này trong vòng 10 phút.",
    "stepUp.signInAgain": "Đăng nhập lại",
    "stepUp.oidcDescription":
      "Tài khoản chưa có mật khẩu hoặc email đã xác minh để xác nhận tại đây. Hãy xác nhận lại qua cổng đăng nhập.",
    "stepUp.continueWithPortal": "Tiếp tục qua cổng đăng nhập",
    "stepUp.noMethodDescription":
      "Tài khoản chưa có phương thức xác nhận khả dụng. Hãy đăng xuất, đăng nhập lại rồi thực hiện lại thao tác trong vòng 10 phút.",
    "stepUp.signOut": "Đăng xuất",
    "stepUp.signingOut": "Đang đăng xuất...",
    "stepUp.methodPasskey": "Passkey",
    "stepUp.passkeyIntro":
      "Dùng khóa màn hình, vân tay, khuôn mặt hoặc khóa bảo mật trên thiết bị để xác nhận.",
    "stepUp.passkeyOnlyIntro":
      "Phiên đăng nhập này chỉ có thể xác nhận lại bằng passkey. Dùng khóa màn hình, vân tay, khuôn mặt hoặc khóa bảo mật trên thiết bị.",
    "stepUp.passkeySubmit": "Xác nhận bằng passkey",
    "stepUp.passkeyWaiting": "Đang chờ passkey...",
    "stepUp.passkeyCancelled":
      "Đã hủy xác thực passkey. Bạn có thể thử lại hoặc chọn cách khác.",
    "stepUp.passkeyInvalid":
      "Không thể xác minh passkey này. Hãy thử lại hoặc chọn cách khác.",
    "stepUp.passkeyClone":
      "Passkey này không được chấp nhận vì có dấu hiệu bị sao chép. Hãy chọn cách khác và kiểm tra danh sách passkey trong Cài đặt.",
    "stepUp.passkeyUnavailable":
      "Tài khoản không còn passkey nào dùng được. Hãy chọn cách khác.",
    "stepUp.passkeyUnsupported":
      "Trình duyệt này không hỗ trợ passkey. Hãy chọn cách khác.",
    "stepUp.passkeyFailed": "Không thể dùng passkey lúc này. Hãy thử lại.",
    "stepUp.passkeyBrowserUnsupported":
      "Phiên này chỉ có thể xác nhận bằng passkey nhưng trình duyệt này không hỗ trợ passkey. Hãy đăng xuất rồi đăng nhập lại để tiếp tục.",
    "security.overviewTitle": "Bảo mật tài khoản",
    "security.overviewDescription":
      "Trạng thái xác minh, lần xác nhận danh tính gần đây và các phương thức bạn có thể dùng để đăng nhập.",
    "security.overviewLoading": "Đang tải tổng quan bảo mật",
    "security.overviewErrorTitle": "Chưa thể tải tổng quan bảo mật",
    "security.overviewError": "Không thể tải tổng quan bảo mật. Hãy thử lại.",
    "security.forbiddenTitle": "Không thể xem thông tin bảo mật",
    "security.forbidden":
      "Phiên hiện tại không được phép xem thông tin này. Hãy đăng nhập lại rồi thử lại.",
    "security.retryWait": "{label} ({seconds}s)",
    "security.rateLimited":
      "Bạn đã thao tác quá nhiều lần. Hãy thử lại sau {seconds} giây.",
    "security.busy":
      "Tính năng tạm thời không khả dụng. Hãy thử lại sau {seconds} giây.",
    "security.networkError":
      "Không kết nối được tới TutorHub. Hãy kiểm tra mạng rồi thử lại.",
    "security.emailLabel": "Email",
    "security.emailVerified": "Đã xác minh",
    "security.emailUnverified": "Chưa xác minh",
    "security.passwordLabel": "Mật khẩu",
    "security.passwordSet": "Đã đặt",
    "security.passwordNotSet": "Chưa đặt",
    "security.mfaLabel": "Xác thực hai lớp",
    "security.mfaOff": "Chưa bật",
    "security.recentAuthLabel": "Xác nhận danh tính",
    "security.recentAuthActive": "Còn hiệu lực đến {time}",
    "security.recentAuthInactive": "Chưa xác nhận trong 10 phút gần nhất",
    "security.recentAuthHint":
      "Các thao tác nhạy cảm như đổi mật khẩu, liên kết danh tính hoặc quản lý lời mời cần xác nhận danh tính trong 10 phút gần nhất.",
    "security.confirmNow": "Xác nhận ngay",
    "security.methodsTitle": "Phương thức đăng nhập",
    "security.methodsLoading": "Đang tải phương thức đăng nhập",
    "security.methodsErrorTitle": "Chưa thể tải phương thức đăng nhập",
    "security.methodsError":
      "Không thể tải danh sách phương thức đăng nhập. Hãy thử lại.",
    "security.methodsEmpty": "Chưa có phương thức đăng nhập nào",
    "security.methodsEmptyDescription":
      "Đặt mật khẩu hoặc liên kết một danh tính để có thêm cách đăng nhập.",
    "security.methodPassword": "Mật khẩu",
    "security.methodPasswordChanged": "Đổi lần gần nhất {date}",
    "security.methodPasswordNoDate": "Đã đặt mật khẩu",
    "security.kindEmail": "Mã đăng nhập qua email",
    "security.kindOidc": "Đăng nhập một lần (OIDC)",
    "security.kindOauth": "Tài khoản {provider}",
    "security.kindOauthGeneric": "Tài khoản liên kết",
    "security.kindPhone": "Số điện thoại",
    "security.kindPasskey": "Passkey",
    "security.methodLastUsed": "Dùng gần nhất {date}",
    "security.methodNeverUsed": "Chưa dùng để đăng nhập",
    "security.sessionsTitle": "Thiết bị đang đăng nhập",
    "security.sessionsDescription":
      "Các phiên đăng nhập còn hiệu lực trên trình duyệt và thiết bị của bạn. Hãy đăng xuất thiết bị bạn không nhận ra.",
    "security.sessionsLoading": "Đang tải danh sách thiết bị",
    "security.sessionsErrorTitle": "Chưa thể tải danh sách thiết bị",
    "security.sessionsError": "Không thể tải các phiên đăng nhập. Hãy thử lại.",
    "security.sessionsEmpty": "Không có phiên đăng nhập nào",
    "security.sessionsEmptyDescription":
      "Không tìm thấy phiên đăng nhập nào còn hiệu lực.",
    "security.sessionUnknownDevice": "Thiết bị không xác định",
    "security.sessionCurrent": "Thiết bị này",
    "security.sessionMethods": "Đăng nhập bằng: {methods}",
    "security.sessionCreated": "Bắt đầu {date}",
    "security.sessionLastSeen": "Hoạt động gần nhất {date}",
    "security.sessionPersistent": "Duy trì đăng nhập đến {date}",
    "security.sessionExpires": "Hết hạn {date}",
    "security.sessionRevoke": "Đăng xuất",
    "security.sessionRevokeFor": "Đăng xuất {device} (bắt đầu {date})",
    "security.sessionRevoking": "Đang đăng xuất...",
    "security.sessionRevoked": "Đã đăng xuất {device}.",
    "security.sessionGone": "Phiên này đã kết thúc trước đó.",
    "security.sessionCannotRevokeCurrent":
      "Không thể đăng xuất thiết bị hiện tại tại đây. Hãy dùng nút Đăng xuất của ứng dụng.",
    "security.sessionActionError":
      "Không thể đăng xuất phiên này. Hãy thử lại.",
    "security.authMethodPassword": "Mật khẩu",
    "security.authMethodEmailCode": "Mã email",
    "security.authMethodFederated": "Đăng nhập một lần",
    "security.authMethodTotp": "Ứng dụng xác thực",
    "security.authMethodPasskey": "Passkey",
    "security.authMethodUnknown": "Phương thức khác",
    "security.revokeOthers": "Đăng xuất khỏi các thiết bị khác",
    "security.revokeOthersNone": "Chỉ có thiết bị này đang đăng nhập.",
    "security.revokeOthersTitle": "Đăng xuất khỏi các thiết bị khác?",
    "security.revokeOthersDescription":
      "{count} phiên đăng nhập khác sẽ kết thúc ngay. Thiết bị này vẫn giữ đăng nhập.",
    "security.revokeOthersConfirm": "Đăng xuất các thiết bị khác",
    "security.revokeOthersRunning": "Đang đăng xuất...",
    "security.revokeOthersDone": "Đã đăng xuất {count} phiên khác.",
    "security.revokeOthersNoneDone": "Không còn phiên nào khác cần đăng xuất.",
    "security.cancel": "Hủy",
    "security.dialogCloseLabel": "Đóng hộp thoại",
    "security.passkeysLabel": "Passkey",
    "security.passkeyCount": "{count} passkey",
    "security.passkeyNone": "Chưa có",
    "security.methodPasskeys": "Passkey",
    "security.methodPasskeyCount": "{count} passkey đang hoạt động",
    "passkeys.title": "Passkey",
    "passkeys.description":
      "Đăng nhập không cần mật khẩu bằng khóa màn hình, vân tay hoặc khóa bảo mật. Passkey nằm trên thiết bị hoặc trình quản lý mật khẩu của bạn; TutorHub chỉ lưu khóa công khai.",
    "passkeys.add": "Thêm passkey",
    "passkeys.addTitle": "Thêm passkey mới",
    "passkeys.nameLabel": "Tên passkey",
    "passkeys.nameHint": "Giúp bạn nhận ra thiết bị, tối đa 80 ký tự.",
    "passkeys.nameRequired": "Hãy nhập tên cho passkey.",
    "passkeys.nameTooLong": "Tên passkey tối đa 80 ký tự.",
    "passkeys.nameInvalid": "Tên passkey chứa ký tự không hợp lệ.",
    "passkeys.create": "Tạo passkey",
    "passkeys.creating": "Đang chờ thiết bị...",
    "passkeys.cancel": "Hủy",
    "passkeys.added": 'Đã thêm passkey "{label}".',
    "passkeys.loading": "Đang tải danh sách passkey",
    "passkeys.errorTitle": "Chưa thể tải passkey",
    "passkeys.error": "Không thể tải danh sách passkey. Hãy thử lại.",
    "passkeys.empty": "Chưa có passkey nào",
    "passkeys.emptyDescription":
      "Thêm passkey để đăng nhập nhanh và an toàn hơn mà không cần mật khẩu.",
    "passkeys.synced": "Đã đồng bộ",
    "passkeys.deviceBound": "Trên thiết bị",
    "passkeys.created": "Tạo lúc {date}",
    "passkeys.lastUsed": "Dùng gần nhất {date}",
    "passkeys.neverUsed": "Chưa dùng để đăng nhập",
    "passkeys.rename": "Đổi tên",
    "passkeys.renameFor": "Đổi tên passkey {label}",
    "passkeys.save": "Lưu tên",
    "passkeys.saving": "Đang lưu...",
    "passkeys.renamed": "Đã đổi tên passkey.",
    "passkeys.remove": "Xóa",
    "passkeys.removeFor": "Xóa passkey {label}",
    "passkeys.removeTitle": "Xóa passkey này?",
    "passkeys.removeDescription":
      'Bạn sẽ không thể đăng nhập TutorHub bằng passkey "{label}" nữa. Passkey có thể vẫn còn trên thiết bị; hãy xóa cả ở đó nếu không cần dùng.',
    "passkeys.removeConfirm": "Xóa passkey",
    "passkeys.removing": "Đang xóa...",
    "passkeys.removed": "Đã xóa passkey.",
    "passkeys.lastMethod":
      "Không thể xóa passkey này vì đây là phương thức đăng nhập cuối cùng của bạn. Hãy đặt mật khẩu hoặc liên kết một danh tính khác trước.",
    "passkeys.exists": "Passkey này đã được đăng ký cho tài khoản của bạn.",
    "passkeys.createCancelled": "Đã hủy tạo passkey.",
    "passkeys.unsupported": "Trình duyệt này không hỗ trợ passkey.",
    "passkeys.unsupportedNote":
      "Trình duyệt này không hỗ trợ tạo passkey. Bạn vẫn có thể đổi tên hoặc xóa passkey hiện có.",
    "passkeys.notFound":
      "Passkey này không còn tồn tại. Danh sách đã được làm mới.",
    "passkeys.reauthRequired":
      "Hãy xác nhận danh tính để tiếp tục thao tác với passkey.",
    "passkeys.rateLimited":
      "Bạn đã thao tác quá nhiều lần. Hãy thử lại sau {seconds} giây.",
    "passkeys.rateLimitedNoWait":
      "Bạn đã thao tác quá nhiều lần. Hãy thử lại sau ít phút.",
    "passkeys.busy": "Hệ thống đang bận. Hãy thử lại sau {seconds} giây.",
    "passkeys.busyNoWait": "Hệ thống đang bận. Hãy thử lại sau ít phút.",
    "passkeys.network":
      "Không kết nối được tới TutorHub. Hãy kiểm tra mạng rồi thử lại.",
    "passkeys.invalidName": "Tên passkey không hợp lệ. Hãy dùng 1–80 ký tự.",
    "passkeys.actionError":
      "Không thể hoàn tất thao tác với passkey. Hãy thử lại.",
    "passkeys.defaultName": "Passkey",
    "security.authMethodPhone": "Mã SĐT",
    "security.phoneLabel": "Số điện thoại",
    "security.phoneNone": "Chưa thêm",
    "security.phoneVerified": "Đã xác minh",
    "security.phoneStale": "Cần xác minh lại",
    "security.methodPhoneVerified": "Gắn lần đầu {date}",
    "security.methodPhoneLastUsed": "Dùng hoặc xác minh gần nhất {date}",
    "phone.title": "Số điện thoại",
    "phone.description":
      "Đăng nhập nhanh bằng mã gửi qua SMS tới số di động của bạn. Tài khoản vẫn giữ email chính; số điện thoại không dùng để xác nhận các thao tác nhạy cảm.",
    "phone.loading": "Đang tải số điện thoại",
    "phone.errorTitle": "Chưa thể tải số điện thoại",
    "phone.error": "Không thể tải thông tin số điện thoại. Hãy thử lại.",
    "phone.empty": "Chưa có số điện thoại",
    "phone.emptyDescription":
      "Thêm số di động để đăng nhập nhanh bằng mã SMS. Mọi tài khoản vẫn giữ email chính để đăng nhập và nhận thông báo.",
    "phone.add": "Thêm số điện thoại",
    "phone.change": "Đổi số điện thoại",
    "phone.reverify": "Xác minh lại",
    "phone.remove": "Gỡ số điện thoại",
    "phone.verified": "Đã xác minh",
    "phone.stale": "Cần xác minh lại",
    "phone.staleExplanation":
      "Số này đã lâu chưa được dùng nên tạm thời không thể dùng riêng để đăng nhập. Hãy xác minh lại để tiếp tục đăng nhập bằng số điện thoại.",
    "phone.country": "Quốc gia: {country}",
    "phone.verifiedAt": "Gắn lần đầu {date}",
    "phone.lastUsedAt": "Dùng hoặc xác minh gần nhất {date}",
    "phone.formAddTitle": "Thêm số điện thoại mới",
    "phone.formChangeTitle": "Đổi sang số điện thoại khác",
    "phone.formReverifyTitle": "Xác minh lại số điện thoại",
    "phone.reverifyHint": "Nhập lại số {number} để nhận mã xác minh mới.",
    "phone.countryLabel": "Mã quốc gia",
    "phone.numberLabel": "Số di động",
    "phone.numberHint":
      "Ví dụ 0912 345 678 hoặc +84 912 345 678. Không nhận số cố định hoặc số tổng đài.",
    "phone.numberRequired": "Hãy nhập số di động.",
    "phone.sendCode": "Gửi mã xác minh",
    "phone.sending": "Đang gửi...",
    "phone.codeSent": "Đã gửi mã gồm 6 chữ số tới {destination}.",
    "phone.codeSentAfterStepUp":
      "Đã xác nhận danh tính. Mã mới gồm 6 chữ số vừa được gửi tới {destination}.",
    "phone.codeExpiresIn": "Mã hết hạn sau {time}.",
    "phone.codeExpired": "Mã đã hết hạn. Hãy gửi lại mã để nhận mã mới.",
    "phone.codeLabel": "Mã xác minh 6 số",
    "phone.codeRequired": "Hãy nhập mã gồm 6 chữ số.",
    "phone.codeFormat": "Mã gồm đúng 6 chữ số.",
    "phone.verify": "Xác minh số",
    "phone.verifying": "Đang xác minh...",
    "phone.resend": "Gửi lại mã",
    "phone.resendWait": "Gửi lại mã ({seconds}s)",
    "phone.otherNumber": "Nhập số khác",
    "phone.cancel": "Hủy",
    "phone.added": "Đã thêm số điện thoại {number}.",
    "phone.changed": "Đã đổi sang số {number}.",
    "phone.reverified": "Đã xác minh lại số {number}.",
    "phone.removed":
      "Đã gỡ số điện thoại. Các thiết bị khác đã được đăng xuất.",
    "phone.removeTitle": "Gỡ số điện thoại này?",
    "phone.removeDescription":
      "Bạn sẽ không thể đăng nhập bằng mã gửi tới {number} nữa. Để bảo vệ tài khoản, các thiết bị khác sẽ bị đăng xuất.",
    "phone.removeConfirm": "Gỡ số",
    "phone.removing": "Đang gỡ...",
    "phone.invalidNumber":
      "Số này không hợp lệ hoặc không được hỗ trợ. Hãy nhập số di động của quốc gia được hỗ trợ (không nhận số cố định hoặc số tổng đài).",
    "phone.codeInvalid":
      "Mã xác minh không đúng hoặc đã hết hạn. Hãy kiểm tra lại hoặc gửi lại mã.",
    "phone.inUse":
      "Không thể thêm số này vào tài khoản của bạn. Hãy dùng một số di động khác.",
    "phone.lastMethod":
      "Không thể gỡ số này vì đây là phương thức đăng nhập khả dụng cuối cùng. Hãy đặt mật khẩu, thêm passkey hoặc liên kết một danh tính khác trước.",
    "phone.reauthRequired":
      "Hãy xác nhận danh tính để tiếp tục thay đổi số điện thoại.",
    "phone.assuranceRequired":
      "Tài khoản đã bật passkey hoặc ứng dụng xác thực, nên cần xác minh bằng một trong hai trước khi thay đổi số điện thoại.",
    "phone.delivery":
      "Kênh gửi mã qua điện thoại đang tạm gián đoạn. Hãy thử lại sau.",
    "phone.rateLimited":
      "Bạn đã thao tác quá nhiều lần. Hãy thử lại sau {seconds} giây.",
    "phone.rateLimitedNoWait":
      "Bạn đã thao tác quá nhiều lần. Hãy thử lại sau ít phút.",
    "phone.busy": "Hệ thống đang bận. Hãy thử lại sau {seconds} giây.",
    "phone.busyNoWait": "Hệ thống đang bận. Hãy thử lại sau ít phút.",
    "phone.network":
      "Không kết nối được tới TutorHub. Hãy kiểm tra mạng rồi thử lại.",
    "phone.actionError":
      "Không thể hoàn tất thao tác với số điện thoại. Hãy thử lại.",
    "shell.navigation": "Điều hướng chính",
    "shell.openNavigation": "Mở điều hướng",
    "shell.closeNavigation": "Đóng điều hướng",
    "shell.language": "Ngôn ngữ",
    "shell.profile": "Hồ sơ thử nghiệm",
    "shell.role.teacher": "Giáo viên",
    "shell.role.student": "Học viên",
    "shell.role.guest": "Khách",
    "shell.role.admin": "Quản trị tổ chức",
    "shell.accountSettings": "Thiết lập tài khoản",
    "shell.online": "Có kết nối",
    "shell.offline": "Đang ngoại tuyến",
    "shell.offlineMessage": "Một số dữ liệu có thể chưa được cập nhật.",
    "shell.retryConnection": "Thử lại kết nối",
    "shell.skip": "Chuyển đến nội dung chính",
    "shell.navGroup.learning": "Học tập",
    "shell.navGroup.manage": "Quản lý",
    "shell.collapseSidebar": "Thu gọn thanh bên",
    "systemSettings.title": "Hệ thống",
    "systemSettings.description":
      "Ngôn ngữ, kết nối, thông báo và phiên đăng nhập trên thiết bị này.",
    "systemSettings.languageHint":
      "Ngôn ngữ giao diện TutorHub trên thiết bị này.",
    "systemSettings.connection": "Kết nối",
    "systemSettings.connectionHint": "Trạng thái mạng của trình duyệt.",
    "systemSettings.notifications": "Thông báo",
    "systemSettings.notificationsHint": "Mở trung tâm thông báo của workspace.",
    "systemSettings.session": "Phiên đăng nhập",
    "systemSettings.signOutHint": "Kết thúc phiên TutorHub trên thiết bị này.",
    "shell.expandSidebar": "Mở rộng thanh bên",
    "shell.presence.online": "Đang hoạt động",
    "shell.presence.offline": "Ngoại tuyến",
    "shell.search": "Tìm kiếm",
    "shell.searchPlaceholder": "Tìm kiếm…",
    "shell.searchHint": "Tìm kiếm ({shortcut})",
    "shell.collapseSidebarHint": "Thu gọn thanh bên ({shortcut})",
    "shell.expandSidebarHint": "Mở rộng thanh bên ({shortcut})",
    "shell.help": "Trợ giúp",
    "shell.darkMode": "Chế độ tối",
    "shell.newTag": "Mới",
    "shell.newTagDescription": "Tính năng mới",
    "shell.unreadBadge": "{count} tin chưa đọc",
    "shell.classesCount": "Tổng {count} lớp học",
    "shell.upcomingCount": "{count} buổi học sắp tới",
    "shell.classesFilters": "Bộ lọc Lớp học",
    "shell.classesFilter.all": "Tất cả lớp học",
    "shell.classesFilter.active": "Đang học",
    "shell.classesFilter.archived": "Đã lưu trữ",
    "shell.accountMenu": "Tài khoản",
    "shell.helpAndShortcuts": "Trợ giúp & phím tắt",
    "shell.theme": "Giao diện",
    "shell.themeLight": "Sáng",
    "shell.themeDark": "Tối",
    "systemSettings.themeHint":
      "Sáng hoặc tối cho toàn bộ ứng dụng trên thiết bị này.",
    "command.title": "Tìm kiếm và chuyển nhanh",
    "command.description":
      "Tìm trang, thao tác nhanh hoặc nội dung trong workspace.",
    "command.inputLabel": "Tìm trang, thao tác hoặc nội dung",
    "command.placeholder": "Tìm trang, thao tác hoặc nội dung…",
    "command.groupNavigation": "Điều hướng",
    "command.groupActions": "Thao tác nhanh",
    "command.groupWorkspace": "Kết quả trong workspace",
    "command.results": "Kết quả tìm kiếm",
    "command.noMatches": "Không có trang hay thao tác nào khớp “{query}”.",
    "command.workspaceHint":
      "Nhập từ 2 ký tự để tìm buổi học, cuộc trò chuyện và tệp trong workspace.",
    "command.workspaceLoading": "Đang tìm trong workspace…",
    "command.workspaceEmpty":
      "Không tìm thấy nội dung nào cho “{query}” trong workspace.",
    "command.workspaceError": "Không tải được kết quả trong workspace.",
    "command.darkOn": "Bật chế độ tối",
    "command.darkOff": "Tắt chế độ tối",
    "command.openHelp": "Mở Trợ giúp & phím tắt",
    "command.hint": "↑↓ để chọn · Enter để mở · Esc để đóng",
    "command.close": "Đóng tìm kiếm",
    "help.title": "Trợ giúp & phím tắt",
    "help.description":
      "Phím tắt, hướng dẫn nhanh theo khu vực và trạng thái phiên làm việc.",
    "help.shortcutsTitle": "Phím tắt bàn phím",
    "help.shortcutSearch": "Tìm kiếm và chuyển nhanh",
    "help.shortcutSidebar": "Thu gọn hoặc mở rộng thanh bên",
    "help.shortcutFormat": "Đậm, nghiêng, gạch chân trong ô soạn tin",
    "help.shortcutCode": "Chèn khối mã trong ô soạn tin",
    "help.shortcutNewline": "Xuống dòng khi soạn tin nhắn hoặc hỏi Lavie AI",
    "help.shortcutEscape": "Đóng hộp thoại hoặc ngăn kéo điều hướng",
    "help.guidesTitle": "Hướng dẫn nhanh",
    "help.guideClassrooms": "Lớp học & phòng trực tuyến",
    "help.guideClassroomsHint":
      "Tạo lớp, mời thành viên và vào phòng học trực tuyến.",
    "help.guideMessages": "Tin nhắn & Lavie AI",
    "help.guideMessagesNoLavie": "Tin nhắn",
    "help.guideMessagesHint": "Trao đổi với lớp và hỏi trợ lý Lavie AI.",
    "help.guideMessagesHintNoLavie":
      "Trao đổi riêng hoặc theo lớp với giáo viên và học viên.",
    "help.guideCalendar": "Lịch học & bình chọn lịch rảnh",
    "help.guideCalendarHint":
      "Xem buổi học sắp tới và chọn khung giờ phù hợp cho cả nhóm.",
    "help.guideSecurity": "Bảo mật tài khoản (2FA / Passkey)",
    "help.guideSecurityHint":
      "Bật xác minh hai bước và đăng nhập bằng passkey.",
    "help.statusTitle": "Trạng thái phiên & hệ thống",
    "help.statusConnection": "Kết nối",
    "help.statusWorkspace": "Workspace",
    "help.statusRole": "Vai trò",
    "help.openSystemSettings": "Mở Thiết lập › Hệ thống",
    "help.close": "Đóng trợ giúp",
    "auth.signInTitle": "Đăng nhập vào TutorHub",
    "auth.signInDescription":
      "Tiếp tục qua nhà cung cấp danh tính được tổ chức phê duyệt. Mật khẩu và token nhà cung cấp không được lưu trong trình duyệt TutorHub.",
    "auth.signInAction": "Tiếp tục đăng nhập",
    "auth.signInAgain": "Đăng nhập lại",
    "auth.signOut": "Đăng xuất",
    "auth.signedOutTitle": "Bạn đã đăng xuất",
    "auth.signedOutDescription":
      "Phiên TutorHub trên thiết bị này đã được thu hồi.",
    "auth.unavailableTitle": "Chưa thể kiểm tra phiên đăng nhập",
    "auth.unavailableDescription":
      "Dịch vụ xác thực hiện không sẵn sàng. Hãy kiểm tra kết nối hoặc thử lại sau.",
    "workspace.kicker": "Thiết lập không gian học tập",
    "workspace.createTitle": "Tạo workspace đầu tiên",
    "workspace.createDescription":
      "Workspace là phạm vi riêng cho thành viên, lớp học và dữ liệu của tổ chức. Bạn sẽ được gán quyền quản trị sau khi tạo.",
    "workspace.stepIdentity": "Xác lập không gian và quyền quản trị tổ chức.",
    "workspace.stepClasses": "Tạo lớp học trong đúng phạm vi dữ liệu.",
    "workspace.stepInvite": "Mời giáo viên và học viên ở bước tiếp theo.",
    "workspace.detailsTitle": "Thông tin workspace",
    "workspace.detailsDescription":
      "Tên có thể thay đổi sau; địa chỉ ngắn dùng để nhận diện workspace.",
    "workspace.nameLabel": "Tên tổ chức hoặc nhóm học",
    "workspace.namePlaceholder": "Ví dụ: Khoa Công nghệ thông tin",
    "workspace.slugLabel": "Địa chỉ workspace",
    "workspace.slugHelp": "Dùng 3–63 chữ thường, chữ số hoặc dấu gạch ngang.",
    "workspace.createAction": "Tạo workspace",
    "workspace.creating": "Đang tạo workspace...",
    "workspace.createError":
      "Chưa thể tạo workspace. Hãy kiểm tra lại thông tin.",
    "workspace.createAnotherAction": "Tạo workspace mới",
    "workspace.createAnotherTitle": "Tạo thêm workspace",
    "workspace.createAnotherDescription":
      "Tạo một phạm vi tổ chức độc lập. Bạn sẽ trở thành quản trị viên và được chuyển sang workspace mới sau khi hoàn tất.",
    "workspace.createAnotherSuccess": "Đã tạo và chuyển sang workspace mới.",
    "workspace.createCloseLabel": "Đóng biểu mẫu tạo workspace",
    "workspace.selectTitle": "Chọn workspace để tiếp tục",
    "workspace.selectDescription":
      "Mọi lớp học và quyền thao tác sẽ được giới hạn trong workspace đang chọn.",
    "workspace.selectError":
      "Chưa thể chuyển workspace. Hãy thử lại hoặc kiểm tra membership.",
    "workspace.switching": "Đang chuyển workspace...",
    "workspace.activeLabel": "Workspace đang hoạt động",
    "workspace.menuLabel": "Không gian làm việc",
    "workspace.noActive": "Bạn chưa có workspace đang hoạt động để chọn.",
    "workspace.managementLoading": "Đang tải thông tin workspace",
    "workspace.managementForbiddenTitle": "Bạn chưa thể xem workspace này",
    "workspace.managementForbiddenDescription":
      "Membership hiện tại không có quyền xem workspace đang hoạt động.",
    "workspace.managementLoadErrorTitle": "Chưa thể tải workspace",
    "workspace.managementLoadErrorDescription":
      "Kiểm tra kết nối rồi thử tải lại thông tin workspace.",
    "workspace.managementKicker": "Phạm vi tổ chức",
    "workspace.managementTitle": "Thông tin workspace",
    "workspace.managementDescription":
      "Xem phạm vi dữ liệu đang hoạt động, vai trò của bạn và cấu hình tổ chức.",
    "workspace.statusActive": "Đang hoạt động",
    "workspace.statusSuspended": "Tạm ngưng",
    "workspace.statusArchived": "Đã lưu trữ",
    "workspace.overviewTitle": "Tổng quan workspace",
    "workspace.overviewDescription":
      "Thông tin này được Core API giới hạn theo workspace đang hoạt động.",
    "workspace.localeLabel": "Ngôn ngữ mặc định",
    "workspace.timezoneLabel": "Múi giờ mặc định",
    "workspace.timezoneHelp": "Dùng tên múi giờ IANA, ví dụ Asia/Ho_Chi_Minh.",
    "workspace.roleLabel": "Vai trò của bạn",
    "workspace.updatedLabel": "Cập nhật gần nhất",
    "workspace.manageRestrictedTitle": "Chỉ quản trị viên được chỉnh sửa",
    "workspace.manageRestrictedDescription":
      "Bạn vẫn có thể xem thông tin workspace; thay đổi và lưu trữ cần quyền quản trị tổ chức.",
    "workspace.editTitle": "Cấu hình workspace",
    "workspace.editDescription":
      "Cập nhật tên, địa chỉ ngắn, ngôn ngữ và múi giờ mặc định.",
    "workspace.nameValidation": "Tên phải có từ 2 đến 120 ký tự.",
    "workspace.slugValidation":
      "Địa chỉ phải có 3–63 chữ thường, chữ số hoặc dấu gạch ngang.",
    "workspace.timezoneValidation": "Hãy nhập một múi giờ IANA hợp lệ.",
    "workspace.updateAction": "Lưu cấu hình",
    "workspace.updating": "Đang lưu...",
    "workspace.updateSuccess": "Đã cập nhật workspace.",
    "workspace.updateError": "Chưa thể cập nhật workspace. Hãy thử lại.",
    "workspace.updateForbidden":
      "Phiên hiện tại không còn quyền cập nhật workspace này.",
    "workspace.updateConflict":
      "Workspace đã được thay đổi ở nơi khác. Tải bản mới nhất trước khi lưu lại.",
    "workspace.reloadLatest": "Tải bản mới nhất",
    "workspace.archiveTitle": "Lưu trữ workspace",
    "workspace.archiveDescription":
      "Lưu trữ sẽ chặn thao tác nghiệp vụ mới nhưng không xóa dữ liệu lịch sử.",
    "workspace.archiveAction": "Lưu trữ workspace",
    "workspace.archiveCloseLabel": "Đóng xác nhận lưu trữ",
    "workspace.archiveConfirmTitle": "Xác nhận lưu trữ workspace",
    "workspace.archiveConfirmDescription":
      "Bạn sắp lưu trữ {name}. Hành động này sẽ xoay phiên và bỏ workspace khỏi phạm vi đang hoạt động.",
    "workspace.archiveWarning":
      "Bạn phải còn ít nhất một workspace đang hoạt động khác mà mình quản trị.",
    "workspace.archiveConfirmAction": "Xác nhận lưu trữ",
    "workspace.archiving": "Đang lưu trữ...",
    "workspace.archiveError": "Chưa thể lưu trữ workspace. Hãy thử lại.",
    "workspace.archiveForbidden":
      "Phiên hiện tại không có quyền lưu trữ workspace này.",
    "workspace.archiveConflict":
      "Workspace đã thay đổi hoặc đây là workspace quản trị cuối cùng. Tải dữ liệu mới nhất để kiểm tra.",
    "workspace.cancelAction": "Hủy",
    "workspace.listTitle": "Workspace của bạn",
    "workspace.listDescription":
      "Danh sách membership và trạng thái workspace thuộc tài khoản hiện tại.",
    "workspace.listLoading": "Đang tải danh sách workspace",
    "workspace.listErrorTitle": "Chưa thể tải danh sách workspace",
    "workspace.listErrorDescription":
      "Danh sách membership hiện không sẵn sàng. Hãy thử lại.",
    "workspace.listEmptyTitle": "Chưa có workspace",
    "workspace.listEmptyDescription":
      "Workspace sẽ xuất hiện tại đây sau khi membership được tạo.",
    "workspace.activeShort": "Đang chọn",
    "workspace.auditLink": "Xem nhật ký kiểm toán",
    "workspace.auditLinkDescription":
      "Theo dõi các thao tác quản trị nhạy cảm trong workspace này.",
    "capabilities.title": "Tính năng và hạn mức",
    "capabilities.description":
      "Giá trị hiệu lực do Core API quyết định cho workspace hiện tại; giao diện không tự suy đoán quyền hoặc hạn mức.",
    "capabilities.loading": "Đang tải tính năng và hạn mức",
    "capabilities.refreshing": "Đang đồng bộ giá trị mới nhất từ máy chủ...",
    "capabilities.errorTitle": "Chưa thể tải tính năng và hạn mức",
    "capabilities.errorDescription":
      "Các thao tác mở rộng được khóa an toàn cho đến khi tải lại cấu hình từ máy chủ.",
    "capabilities.forbiddenTitle": "Không thể xem cấu hình workspace",
    "capabilities.forbiddenDescription":
      "Membership hiện tại không còn quyền đọc capability của workspace này.",
    "capabilities.enabled": "Đang bật",
    "capabilities.disabled": "Đang tắt",
    "capabilities.featureMembershipInvitations": "Lời mời thành viên",
    "capabilities.featureClassManagement": "Quản lý lớp học",
    "capabilities.featureClassInviteLinks": "Liên kết mời vào lớp",
    "capabilities.featureClassSessionScheduling": "Lên lịch buổi học trong lớp",
    "capabilities.featureClassSessionRecurrence": "Lịch lặp lại cho buổi học",
    "capabilities.featureConversations": "Cuộc trò chuyện",
    "capabilities.featureFileUploads": "Tải tệp lên",
    "capabilities.featureClassroomMediaRooms": "Phòng học trực tuyến",
    "capabilities.featureClassroomWhiteboards": "Bảng vẽ lớp học",
    "capabilities.featureClassroomCodeTool": "Công cụ Code trong lớp học",
    "capabilities.featureClassroomCodeCollaboration":
      "Không gian Code cộng tác trong lớp học",
    "capabilities.featureCodeSnippetLibrary":
      "Kho Snippet và bản nháp Code bền vững",
    "capabilities.featureClassroomFilesTool":
      "Công cụ Tài liệu (PDF/ảnh) trong lớp học",
    "capabilities.featureClassroomPdfCollaboration":
      "Trình chiếu PDF và chú thích cộng tác trong lớp học",
    "capabilities.featureLavieAI": "Trợ lý Lavie AI",
    "capabilities.featureLavieVoice": "Giọng nói Lavie",
    "capabilities.featureLavieImageGeneration": "Tạo ảnh bằng Lavie",
    "capabilities.quotaLavieDailyImages":
      "Số ảnh Lavie mỗi thành viên mỗi ngày",
    "capabilities.quotaLavieDailyVoiceMinutes":
      "Số phút giọng nói Lavie mỗi thành viên mỗi ngày",
    "capabilities.featureLavieStudentFullSolutions":
      "Cho học sinh xem lời giải chi tiết",
    "capabilities.quotaLavieDailyRuns": "Lượt Lavie mỗi thành viên mỗi ngày",
    "capabilities.quotaLavieDailyDeepRuns":
      "Lượt suy luận sâu mỗi thành viên mỗi ngày",
    "capabilities.quotaLavieMonthlyTokens": "Token Lavie mỗi tổ chức mỗi tháng",
    "capabilities.featureChatStickers":
      "Sticker trong tin nhắn và chat phòng học",
    "capabilities.featureInstantStudyRooms": "Phòng học nhóm tức thời",
    "capabilities.featureInAppNotifications": "Thông báo trong ứng dụng",
    "capabilities.featureAvailabilityPolls": "Khảo sát thời gian rảnh",
    "capabilities.quotaMembers": "Thành viên workspace",
    "capabilities.quotaActiveClasses": "Lớp đang hoạt động",
    "capabilities.quotaInviteCreations": "Lượt tạo lời mời mỗi giờ",
    "capabilities.quotaActiveAvailabilityPolls":
      "Khảo sát thời gian đang hoạt động",
    "capabilities.quotaAvailabilityPollRangeDays":
      "Số ngày tối đa mỗi khảo sát",
    "capabilities.quotaAvailabilityPollSlots": "Khung giờ tối đa mỗi khảo sát",
    "capabilities.quotaAvailabilityPollParticipants":
      "Người tham gia tối đa mỗi khảo sát",
    "capabilities.quotaAvailabilityPollCreations": "Lượt tạo khảo sát mỗi giờ",
    "capabilities.quotaAvailabilityPollCapabilityCreations":
      "Lượt tạo liên kết khảo sát mỗi giờ",
    "capabilities.quotaActiveStudyMeetings": "Lịch học nhóm đang hoạt động",
    "capabilities.quotaStudyMeetingCreations": "Lượt tạo lịch học nhóm mỗi giờ",
    "capabilities.quotaMessages": "Tin nhắn tối đa mỗi workspace",
    "capabilities.quotaMessageSends": "Lượt gửi tin nhắn mỗi giờ",
    "capabilities.quotaFiles": "Số tệp tối đa mỗi workspace",
    "capabilities.quotaFileBytes": "Tổng dung lượng tệp (byte)",
    "capabilities.quotaSingleFileBytes": "Dung lượng tối đa mỗi tệp (byte)",
    "capabilities.quotaFileUploadIntents": "Lượt tạo upload intent mỗi giờ",
    "capabilities.quotaActiveMediaSpaces": "Phòng trực tuyến đang hoạt động",
    "capabilities.quotaMediaParticipantsPerSpace":
      "Người tham gia tối đa mỗi phòng",
    "capabilities.quotaActiveMediaParticipants":
      "Người tham gia trực tuyến đang hoạt động",
    "capabilities.quotaMediaSpaceStarts": "Lượt bắt đầu phòng mỗi giờ",
    "capabilities.quotaWhiteboardConnections":
      "Kết nối bảng vẽ tối đa mỗi workspace",
    "capabilities.quotaWhiteboardDocuments":
      "Tài liệu bảng vẽ tối đa mỗi workspace",
    "capabilities.quotaWhiteboardOperations":
      "Thao tác bảng vẽ tối đa mỗi phút",
    "capabilities.quotaWhiteboardStorageBytes":
      "Dung lượng bảng vẽ tối đa (byte)",
    "capabilities.quotaCodeSnippetsPerMember":
      "Snippet Code tối đa mỗi thành viên",
    "capabilities.quotaCodeStorageBytes":
      "Dung lượng Code tối đa mỗi workspace (byte)",
    "capabilities.quotaUsage": "{used}/{limit} đã dùng",
    "capabilities.quotaRemaining": "Còn lại {remaining}",
    "capabilities.quotaReset": "Đặt lại lúc {date}",
    "capabilities.readonlyDescription":
      "Chỉ quản trị viên tổ chức được phép thay đổi các giá trị này.",
    "capabilities.featuresLegend": "Điều khiển tính năng",
    "capabilities.quotasLegend": "Giới hạn workspace",
    "capabilities.quotaValidation": "Hạn mức phải là số nguyên từ 1 trở lên.",
    "capabilities.updateAction": "Lưu tính năng và hạn mức",
    "capabilities.updating": "Đang lưu...",
    "capabilities.updateSuccess": "Đã cập nhật tính năng và hạn mức.",
    "capabilities.draftSaved":
      "Bản nháp cấu hình được giữ an toàn trong tab này cho đến khi lưu hoặc tải lại.",
    "capabilities.updateError":
      "Chưa thể cập nhật cấu hình. Hãy kiểm tra kết nối rồi thử lại.",
    "capabilities.updateInvalid":
      "Một giá trị nằm ngoài giới hạn an toàn mà máy chủ cho phép.",
    "capabilities.updateForbidden":
      "Phiên hiện tại không còn quyền quản lý tính năng của workspace.",
    "capabilities.updateConflict":
      "Cấu hình đã thay đổi ở nơi khác. Tải phiên bản mới nhất trước khi lưu lại.",
    "capabilities.reloadLatest": "Tải cấu hình mới nhất",
    "capabilities.reasonLoading":
      "Đang kiểm tra capability; thao tác tạm thời bị khóa.",
    "capabilities.reasonUnavailable":
      "Chưa thể xác minh capability từ máy chủ; thao tác bị khóa an toàn.",
    "capabilities.reasonFeatureDisabled":
      "Tính năng này đang bị tắt cho workspace hiện tại.",
    "capabilities.reasonQuotaExhausted":
      "Workspace đã dùng hết hạn mức cho thao tác này.",
    "capabilities.reasonRateLimited":
      "Đã đạt giới hạn thao tác trong cửa sổ hiện tại. Hãy thử lại sau.",
    "capabilities.operationCreateClass": "Tạo lớp",
    "capabilities.operationActivateClass": "Kích hoạt lớp",
    "capabilities.operationRestoreClass": "Khôi phục lớp hoạt động",
    "capabilities.operationCreateClassInvite": "Tạo liên kết mời lớp",
    "capabilities.operationJoinClass": "Tham gia bằng liên kết lớp",
    "capabilities.operationAcceptInvitation": "Chấp nhận lời mời workspace",
    "capabilities.operationCreateConversation": "Tạo cuộc trò chuyện",
    "audit.backToWorkspace": "← Quay lại workspace",
    "audit.kicker": "Bảo mật workspace",
    "audit.title": "Nhật ký hoạt động",
    "audit.description":
      "Lịch sử bất biến giúp quản trị viên truy vết thao tác nhạy cảm theo request và tài nguyên.",
    "audit.refresh": "Làm mới",
    "audit.forbiddenTitle": "Chỉ quản trị viên được xem nhật ký",
    "audit.forbiddenDescription":
      "Phiên hiện tại không có quyền audit.view trong workspace đang hoạt động.",
    "audit.filterTitle": "Bộ lọc nhật ký",
    "audit.filterDescription":
      "Thu hẹp theo thời gian, hành động, tài nguyên hoặc kết quả. Thời gian nhập theo múi giờ của thiết bị.",
    "audit.occurredFromLabel": "Từ thời điểm",
    "audit.occurredToLabel": "Đến trước thời điểm",
    "audit.actionFilterLabel": "Hành động",
    "audit.actionAll": "Tất cả hành động",
    "audit.outcomeFilterLabel": "Kết quả",
    "audit.outcomeAll": "Tất cả kết quả",
    "audit.outcomeSucceeded": "Thành công",
    "audit.outcomeDenied": "Bị từ chối",
    "audit.outcomeFailed": "Thất bại",
    "audit.resourceTypeLabel": "Loại tài nguyên",
    "audit.resourceTypeHint":
      "Ví dụ: tenant, class, class_enrollment hoặc class_member.",
    "audit.resourceIDLabel": "ID tài nguyên",
    "audit.resourceIDHint":
      "Nhập UUID cùng loại tài nguyên để tìm đúng đối tượng.",
    "audit.applyFilters": "Áp dụng bộ lọc",
    "audit.clearFilters": "Xóa bộ lọc",
    "audit.timeRangeError":
      "Khoảng thời gian không hợp lệ; thời điểm bắt đầu phải sớm hơn thời điểm kết thúc.",
    "audit.resourceTypeError":
      "Loại tài nguyên phải bắt đầu bằng chữ thường và chỉ chứa chữ, số, dấu gạch dưới hoặc dấu chấm.",
    "audit.resourceIDNeedsType":
      "Hãy nhập loại tài nguyên trước khi lọc theo ID.",
    "audit.resourceIDError": "ID tài nguyên phải là UUID hợp lệ.",
    "audit.resultsTitle": "Sự kiện kiểm toán",
    "audit.resultsDescription":
      "Sự kiện mới nhất được hiển thị trước và luôn giới hạn trong workspace hiện tại.",
    "audit.loadedCount": "Đã tải {count} sự kiện",
    "audit.loading": "Đang tải nhật ký hoạt động",
    "audit.errorTitle": "Chưa thể tải nhật ký",
    "audit.errorDescription":
      "Kiểm tra kết nối hoặc quyền truy cập rồi thử lại.",
    "audit.refreshError":
      "Chưa thể làm mới. Các sự kiện đã tải trước đó có thể chưa còn cập nhật.",
    "audit.emptyTitle": "Chưa có sự kiện kiểm toán",
    "audit.emptyDescription":
      "Các thao tác quản trị nhạy cảm sẽ xuất hiện tại đây sau khi được ghi nhận.",
    "audit.filteredEmptyTitle": "Không có sự kiện phù hợp",
    "audit.filteredEmptyDescription":
      "Hãy nới rộng khoảng thời gian hoặc xóa bớt bộ lọc.",
    "audit.tableCaption": "Danh sách sự kiện kiểm toán của workspace",
    "audit.timeColumn": "Thời gian",
    "audit.actorColumn": "Người thực hiện",
    "audit.actionColumn": "Hành động",
    "audit.resourceColumn": "Tài nguyên",
    "audit.outcomeColumn": "Kết quả",
    "audit.requestIDColumn": "Request ID",
    "audit.systemActor": "Hệ thống",
    "audit.unknownActor": "Người dùng không còn hiển thị",
    "audit.resourceUnavailable": "Không có ID",
    "audit.loadMore": "Tải thêm sự kiện",
    "audit.loadingMore": "Đang tải thêm...",
    "audit.loadMoreError":
      "Chưa thể tải trang tiếp theo. Các sự kiện hiện tại vẫn được giữ lại.",
    "audit.resource.tenant": "Workspace",
    "audit.resource.membershipInvitation": "Lời mời thành viên",
    "audit.resource.class": "Lớp học",
    "audit.resource.classEnrollment": "Enrollment lớp",
    "audit.resource.classInviteCode": "Mã mời lớp",
    "audit.resource.classMember": "Thành viên lớp",
    "audit.resource.classSession": "Buổi học trong lớp",
    "audit.resource.availabilityPoll": "Khảo sát thời gian",
    "audit.resource.studyMeeting": "Lịch học nhóm",
    "audit.resource.tenantFeatureControl": "Điều khiển tính năng workspace",
    "audit.resource.ssoConnection": "Kết nối SSO",
    "audit.resource.ssoDomain": "Tên miền SSO",
    "audit.action.ssoConnectionCreate": "Tạo kết nối SSO",
    "audit.action.ssoConnectionUpdate": "Cập nhật kết nối SSO",
    "audit.action.ssoDomainCreate": "Khai báo tên miền SSO",
    "audit.action.ssoDomainRotate": "Đổi mã xác minh tên miền SSO",
    "audit.action.ssoDomainVerify": "Xác minh tên miền SSO",
    "audit.action.ssoDomainDisable": "Vô hiệu hóa tên miền SSO",
    "audit.action.tenantCreate": "Tạo workspace",
    "audit.action.tenantUpdate": "Cập nhật workspace",
    "audit.action.tenantArchive": "Lưu trữ workspace",
    "audit.action.tenantSwitch": "Chuyển workspace đang hoạt động",
    "audit.action.tenantFeatureControlUpdate":
      "Cập nhật tính năng và hạn mức workspace",
    "audit.action.membershipInvitationCreate": "Tạo lời mời thành viên",
    "audit.action.membershipInvitationRevoke": "Thu hồi lời mời thành viên",
    "audit.action.membershipInvitationAccept": "Chấp nhận lời mời thành viên",
    "audit.action.membershipInvitationExpire": "Lời mời thành viên hết hạn",
    "audit.action.classCreate": "Tạo lớp học",
    "audit.action.classUpdate": "Cập nhật lớp học",
    "audit.action.classArchive": "Lưu trữ lớp học",
    "audit.action.classRestore": "Khôi phục lớp học",
    "audit.action.classTransferOwnership": "Chuyển quyền sở hữu lớp",
    "audit.action.classEnrollmentEnroll": "Thêm thành viên vào lớp",
    "audit.action.classEnrollmentSuspend": "Tạm ngưng thành viên lớp",
    "audit.action.classEnrollmentRemove": "Xóa thành viên khỏi lớp",
    "audit.action.classEnrollmentJoin": "Tham gia lớp",
    "audit.action.classEnrollmentLeave": "Rời lớp",
    "audit.action.classEnrollmentUpdateRole": "Đổi vai trò trong lớp",
    "audit.action.classRosterBulk": "Thay đổi roster hàng loạt",
    "audit.action.classInviteCodeCreate": "Tạo mã mời lớp",
    "audit.action.classInviteCodeRevoke": "Thu hồi mã mời lớp",
    "audit.action.classInviteCodeExpire": "Mã mời lớp hết hạn",
    "audit.action.classInviteCodeExhaust": "Mã mời lớp hết lượt dùng",
    "audit.action.classSessionCreate": "Tạo buổi học",
    "audit.action.classSessionUpdate": "Cập nhật buổi học",
    "audit.action.classSessionCancel": "Hủy buổi học",
    "audit.action.classSessionAudienceReplace": "Thay đối tượng buổi học",
    "audit.action.classSessionRsvpRespond": "Phản hồi tham dự buổi học",
    "audit.action.availabilityPollCreate": "Tạo khảo sát thời gian",
    "audit.action.availabilityPollUpdate": "Cập nhật khảo sát thời gian",
    "audit.action.availabilityPollOpen": "Mở khảo sát thời gian",
    "audit.action.availabilityPollClose": "Đóng khảo sát thời gian",
    "audit.action.availabilityPollReopen": "Mở lại khảo sát thời gian",
    "audit.action.availabilityPollCancel": "Hủy khảo sát thời gian",
    "audit.action.availabilityPollRespond": "Phản hồi khảo sát thời gian",
    "audit.action.availabilityPollShare": "Chia sẻ khảo sát thời gian",
    "audit.action.availabilityPollRevoke": "Thu hồi liên kết khảo sát",
    "audit.action.availabilityPollFinalize": "Chốt khảo sát thời gian",
    "audit.action.studyMeetingCreate": "Tạo lịch học nhóm",
    "audit.action.studyMeetingUpdate": "Cập nhật lịch học nhóm",
    "audit.action.studyMeetingCancel": "Hủy lịch học nhóm",
    "invitation.adminTitle": "Lời mời thành viên",
    "invitation.adminDescription":
      "Mời thành viên vào workspace bằng liên kết dùng một lần có thời hạn.",
    "invitation.createAction": "Mời thành viên",
    "invitation.createTitle": "Tạo lời mời thành viên",
    "invitation.createDescription":
      "Chọn email và vai trò. Liên kết chấp nhận chỉ được hiển thị sau khi tạo.",
    "invitation.emailLabel": "Email người được mời",
    "invitation.emailValidation": "Hãy nhập một địa chỉ email hợp lệ.",
    "invitation.roleLabel": "Vai trò trong workspace",
    "invitation.createConfirmAction": "Tạo lời mời",
    "invitation.creating": "Đang tạo lời mời...",
    "invitation.createSuccess":
      "Đã tạo lời mời. Hãy sao chép liên kết trước khi đóng cửa sổ này.",
    "invitation.acceptURLLabel": "Liên kết chấp nhận dùng một lần",
    "invitation.copyAction": "Sao chép liên kết",
    "invitation.copySuccess": "Đã sao chép liên kết.",
    "invitation.copyManual":
      "Trình duyệt không cho phép sao chép tự động. Liên kết đã được chọn để bạn sao chép thủ công.",
    "invitation.listLoading": "Đang tải danh sách lời mời",
    "invitation.listEmptyTitle": "Chưa có lời mời",
    "invitation.listEmptyDescription":
      "Tạo lời mời đầu tiên để thêm giáo viên, học viên hoặc khách vào workspace.",
    "invitation.listErrorTitle": "Chưa thể tải lời mời",
    "invitation.listErrorDescription":
      "Kiểm tra kết nối rồi thử tải lại danh sách lời mời.",
    "invitation.listForbiddenTitle": "Bạn không còn quyền xem lời mời",
    "invitation.listForbiddenDescription":
      "Phiên hiện tại không có quyền quản lý thành viên của workspace này.",
    "invitation.statusPending": "Đang chờ",
    "invitation.statusAccepted": "Đã chấp nhận",
    "invitation.statusRevoked": "Đã thu hồi",
    "invitation.statusExpired": "Đã hết hạn",
    "invitation.expiresLabel": "Hết hạn:",
    "invitation.revokeAction": "Thu hồi",
    "invitation.revokeFor": "Thu hồi lời mời của {email}",
    "invitation.revokeConfirmTitle": "Thu hồi lời mời?",
    "invitation.revokeConfirmDescription":
      "Liên kết dành cho {email} sẽ không thể được sử dụng sau khi thu hồi.",
    "invitation.revokeConfirmAction": "Xác nhận thu hồi",
    "invitation.revoking": "Đang thu hồi...",
    "invitation.revokeSuccess": "Đã thu hồi lời mời của {email}.",
    "invitation.cancelAction": "Hủy",
    "invitation.dialogCloseLabel": "Đóng cửa sổ lời mời",
    "invitation.mutationForbidden":
      "Bạn không còn quyền thực hiện thao tác này.",
    "invitation.mutationConflict":
      "Trạng thái lời mời đã thay đổi hoặc email này đã có lời mời đang chờ. Hãy tải lại danh sách.",
    "invitation.mutationRateLimited":
      "Đã tạo quá nhiều lời mời trong thời gian ngắn. Hãy thử lại sau.",
    "invitation.mutationError":
      "Chưa thể hoàn tất thao tác lời mời. Hãy thử lại.",
    "invitation.mutationRecentAuth":
      "Cần xác nhận danh tính trong 10 phút gần nhất trước khi quản lý lời mời.",
    "invitation.publicTitle": "Lời mời tham gia workspace",
    "invitation.publicLoading": "Đang kiểm tra lời mời",
    "invitation.publicWorkspaceLabel": "Workspace",
    "invitation.publicEmailLabel": "Email được mời",
    "invitation.publicCheckingSession": "Đang kiểm tra phiên đăng nhập...",
    "invitation.publicSignInDescription":
      "Bạn cần đăng nhập bằng tài khoản phù hợp trước khi chấp nhận lời mời.",
    "invitation.publicSignInAction": "Đăng nhập TutorHub",
    "invitation.publicReopenLink":
      "Vì lý do bảo mật, hãy mở lại liên kết lời mời sau khi đăng nhập.",
    "invitation.publicAcceptAction": "Chấp nhận lời mời",
    "invitation.publicAccepting": "Đang chấp nhận...",
    "invitation.publicRetryAccept": "Thử chấp nhận lại",
    "invitation.publicSwitchAction": "Chuyển sang workspace này",
    "invitation.publicUseAnotherAccount": "Dùng tài khoản khác",
    "invitation.publicMismatch":
      "Tài khoản đang đăng nhập không khớp với email của lời mời này.",
    "invitation.publicSessionExpired":
      "Phiên đăng nhập đã hết hạn. Hãy đăng nhập rồi mở lại liên kết lời mời.",
    "invitation.publicAcceptedSessionExpired":
      "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để chọn workspace vừa tham gia.",
    "invitation.publicAcceptError": "Chưa thể chấp nhận lời mời. Hãy thử lại.",
    "invitation.publicUnavailableTitle": "Lời mời không còn khả dụng",
    "invitation.publicUnavailableDescription":
      "Liên kết không hợp lệ, đã hết hạn, đã được dùng hoặc đã bị thu hồi.",
    "invitation.publicLoadErrorTitle": "Chưa thể kiểm tra lời mời",
    "invitation.publicLoadErrorDescription":
      "Kiểm tra kết nối rồi thử tải lại lời mời.",
    "invitation.publicOfflineDescription":
      "Kết nối mạng để kiểm tra và chấp nhận lời mời này.",
    "invitation.publicAcceptedTitle": "Đã tham gia workspace",
    "invitation.publicAcceptedDescription":
      "Tài khoản của bạn đã được thêm vào {tenant}. Bạn có thể tiếp tục vào TutorHub và chọn workspace này.",
    "invitation.publicWorkspaceFallback": "workspace được mời",
    "invitation.publicContinueAction": "Tiếp tục vào TutorHub",
    "accountLink.kicker": "Liên kết tài khoản",
    "accountLink.title": "Liên kết {provider} với tài khoản TutorHub",
    "accountLink.providerFacebook": "Facebook",
    "accountLink.providerGoogle": "Google",
    "accountLink.providerMicrosoft": "Microsoft",
    "accountLink.providerOidc": "đăng nhập một lần (SSO)",
    "accountLink.loading": "Đang kiểm tra yêu cầu liên kết",
    "accountLink.existing":
      "Email {email} đã có tài khoản TutorHub. Đăng nhập đúng tài khoản đó để liên kết {provider}.",
    "accountLink.expiresIn": "Yêu cầu hết hạn sau {time}.",
    "accountLink.unavailableTitle": "Yêu cầu liên kết không còn hiệu lực",
    "accountLink.unavailableDescription":
      "Yêu cầu có thể đã hết hạn, đã được dùng hoặc đã bị hủy. Hãy đăng nhập lại để bắt đầu lại.",
    "accountLink.backToSignIn": "Về trang đăng nhập",
    "accountLink.loadErrorTitle": "Chưa thể kiểm tra yêu cầu liên kết",
    "accountLink.loadErrorDescription":
      "Kết nối tới TutorHub bị gián đoạn. Hãy kiểm tra mạng rồi thử lại.",
    "accountLink.checkingSession": "Đang kiểm tra phiên đăng nhập...",
    "accountLink.signInHeading": "Đăng nhập tài khoản TutorHub hiện có",
    "accountLink.signInDescription":
      "Dùng phương thức bạn đã thiết lập cho tài khoản này. {provider} chỉ được liên kết sau khi bạn xác nhận.",
    "accountLink.providersLoading": "Đang tải phương thức đăng nhập",
    "accountLink.providersErrorTitle": "Chưa tải được phương thức đăng nhập",
    "accountLink.confirmHeading": "Xác nhận liên kết",
    "accountLink.currentAccount": "Tài khoản đang đăng nhập",
    "accountLink.confirmDescription":
      "Sau khi liên kết, bạn có thể đăng nhập TutorHub bằng {provider}. Các thiết bị khác đang đăng nhập tài khoản này sẽ bị đăng xuất.",
    "accountLink.confirm": "Liên kết {provider}",
    "accountLink.confirming": "Đang liên kết...",
    "accountLink.cancel": "Hủy",
    "accountLink.cancelling": "Đang hủy...",
    "accountLink.mismatch":
      "Bạn đang đăng nhập một tài khoản khác với tài khoản của yêu cầu liên kết này. Hãy đăng xuất rồi đăng nhập đúng tài khoản.",
    "accountLink.signOut": "Đăng xuất",
    "accountLink.assuranceRequired":
      "Tài khoản này yêu cầu xác thực mạnh hơn trước khi liên kết. Hãy đăng nhập bằng phương thức bảo mật đã thiết lập rồi thử lại.",
    "accountLink.sessionExpired":
      "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục liên kết.",
    "accountLink.conflict":
      "Phiên đăng nhập vừa thay đổi ở nơi khác. Hãy làm mới phiên rồi thử lại.",
    "accountLink.refreshSession": "Làm mới phiên",
    "accountLink.rateLimited":
      "Bạn đã thử quá nhiều lần. Vui lòng chờ một lát rồi thử lại.",
    "accountLink.rateLimitedWait":
      "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau {seconds} giây.",
    "accountLink.busy": "Hệ thống đang bận. Vui lòng thử lại sau giây lát.",
    "accountLink.networkError":
      "Không kết nối được tới TutorHub. Hãy kiểm tra mạng rồi thử lại.",
    "accountLink.actionError": "Chưa thể hoàn tất. Vui lòng thử lại.",
    "accountLink.retry": "Thử lại",
    "accountLink.retryWait": "Thử lại ({seconds}s)",
    "completeRegistration.kicker": "Hoàn tất đăng ký",
    "completeRegistration.title": "Hoàn tất đăng ký bằng {provider}",
    "completeRegistration.providerFacebook": "Facebook",
    "completeRegistration.providerMicrosoft": "Microsoft",
    "completeRegistration.loading": "Đang kiểm tra yêu cầu đăng ký",
    "completeRegistration.lead":
      "{provider} đã xác nhận bạn. Hãy xác minh một địa chỉ email để hoàn tất tài khoản TutorHub.",
    "completeRegistration.hint": "Gợi ý từ {provider}: {email}",
    "completeRegistration.expiresIn": "Yêu cầu hết hạn sau {time}.",
    "completeRegistration.unavailableTitle":
      "Yêu cầu đăng ký không còn hiệu lực",
    "completeRegistration.unavailableDescription":
      "Yêu cầu có thể đã hết hạn, đã được dùng hoặc đã bị hủy. Hãy đăng nhập lại bằng {provider} để bắt đầu lại.",
    "completeRegistration.backToSignIn": "Về trang đăng nhập",
    "completeRegistration.loadErrorTitle": "Chưa thể kiểm tra yêu cầu đăng ký",
    "completeRegistration.loadErrorDescription":
      "Kiểm tra kết nối mạng rồi thử lại.",
    "completeRegistration.retry": "Thử lại",
    "completeRegistration.signupDisabledNotice":
      "Hiện không thể tạo tài khoản mới. Bạn vẫn có thể dùng email của một tài khoản TutorHub đã có để liên kết.",
    "completeRegistration.emailHeading": "Bước 1: Xác minh email",
    "completeRegistration.emailLabel": "Địa chỉ email",
    "completeRegistration.emailHelp":
      "Chúng tôi sẽ gửi mã 6 chữ số tới email này. Nếu email đã có tài khoản TutorHub, bạn sẽ được hướng dẫn liên kết.",
    "completeRegistration.sendCode": "Gửi mã",
    "completeRegistration.sendingCode": "Đang gửi...",
    "completeRegistration.errorEmail": "Vui lòng nhập địa chỉ email hợp lệ.",
    "completeRegistration.codeHeading": "Bước 2: Nhập mã xác minh",
    "completeRegistration.codeSent":
      "Nếu địa chỉ hợp lệ, mã 6 chữ số đã được gửi tới {email}. Mã có hiệu lực trong {minutes} phút.",
    "completeRegistration.changeEmail": "Đổi email",
    "completeRegistration.otpLabel": "Mã xác minh",
    "completeRegistration.otpHelp": "Mã gồm 6 chữ số.",
    "completeRegistration.errorOtp": "Vui lòng nhập mã gồm 6 chữ số.",
    "completeRegistration.codeExpired":
      "Mã đã hết hạn. Chọn Gửi lại mã để nhận mã mới.",
    "completeRegistration.resend": "Gửi lại mã",
    "completeRegistration.resendWait": "Gửi lại sau {seconds}s",
    "completeRegistration.codeInvalid":
      "Mã không đúng hoặc đã hết hạn. Kiểm tra lại hoặc gửi lại mã mới.",
    "completeRegistration.termsLead": "Tôi đã đọc và đồng ý với ",
    "completeRegistration.userAgreement": "Thỏa thuận người dùng",
    "completeRegistration.termsJoin": " và ",
    "completeRegistration.privacyPolicy": "Chính sách quyền riêng tư",
    "completeRegistration.errorTerms":
      "Bạn cần đồng ý với Thỏa thuận người dùng và Chính sách quyền riêng tư.",
    "completeRegistration.termsChanged":
      "Điều khoản vừa được cập nhật. Vui lòng xem lại và đồng ý lại.",
    "completeRegistration.termsUnavailable":
      "Chưa tải được phiên bản điều khoản hiện hành. Vui lòng thử lại.",
    "completeRegistration.keepSignedIn": "Duy trì đăng nhập",
    "completeRegistration.keepSignedInHint":
      "Giữ đăng nhập trên thiết bị này tối đa 30 ngày. Máy chủ quyết định thời hạn cuối cùng.",
    "completeRegistration.submit": "Hoàn tất đăng ký",
    "completeRegistration.submitting": "Đang hoàn tất...",
    "completeRegistration.submitWait": "Thử lại sau {seconds}s",
    "completeRegistration.cancel": "Hủy đăng ký",
    "completeRegistration.cancelling": "Đang hủy...",
    "completeRegistration.signupDisabled":
      "Hiện không thể tạo tài khoản mới bằng Facebook. Hãy dùng email của một tài khoản TutorHub đã có hoặc liên hệ quản trị viên.",
    "completeRegistration.signupUnavailable":
      "Chưa thể hoàn tất đăng ký với email này. Hãy thử email khác hoặc đăng nhập bằng phương thức bạn đã dùng trước đây.",
    "completeRegistration.conflict":
      "Yêu cầu vừa thay đổi trong lúc xử lý. Vui lòng thử lại.",
    "completeRegistration.rateLimited":
      "Bạn đã thử quá nhiều lần. Vui lòng chờ một lát rồi thử lại.",
    "completeRegistration.rateLimitedWait":
      "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau {seconds} giây.",
    "completeRegistration.busy":
      "Hệ thống đang bận. Vui lòng thử lại sau giây lát.",
    "completeRegistration.networkError":
      "Không kết nối được TutorHub. Kiểm tra mạng rồi thử lại.",
    "completeRegistration.actionError": "Chưa thể hoàn tất. Vui lòng thử lại.",
    "completeRegistration.sessionError":
      "Tài khoản đã sẵn sàng nhưng chưa tải được phiên đăng nhập.",
    "completeRegistration.ssoRequired":
      "Địa chỉ email này thuộc trường học bắt buộc đăng nhập qua SSO trường học nên không dùng được ở đây. Hãy nhập một địa chỉ email cá nhân khác, hoặc hủy đăng ký này rồi chọn “Đăng nhập bằng SSO trường học” trên trang đăng nhập.",
    "completeRegistration.ssoRequiredAction": "Hủy và quay lại đăng nhập",
    "dataDeletion.kicker": "Quyền riêng tư",
    "dataDeletion.title": "Trạng thái yêu cầu xóa dữ liệu Facebook",
    "dataDeletion.loading": "Đang kiểm tra mã xác nhận",
    "dataDeletion.codeLabel": "Mã xác nhận",
    "dataDeletion.statusLabel": "Trạng thái",
    "dataDeletion.receivedTitle": "Đã nhận",
    "dataDeletion.receivedDescription":
      "TutorHub đã nhận yêu cầu xóa dữ liệu và đang xử lý.",
    "dataDeletion.completedTitle": "Đã hoàn tất",
    "dataDeletion.completedDescription":
      "Dữ liệu TutorHub nhận từ Facebook cho yêu cầu này đã được xóa.",
    "dataDeletion.notFoundTitle": "Không tìm thấy mã",
    "dataDeletion.notFoundDescription":
      "Mã xác nhận không đúng hoặc không còn được lưu. Hãy kiểm tra lại đường dẫn bạn nhận được từ Facebook.",
    "dataDeletion.errorTitle": "Chưa thể kiểm tra trạng thái",
    "dataDeletion.errorDescription": "Kiểm tra kết nối mạng rồi thử lại.",
    "dataDeletion.rateLimited":
      "Bạn đã kiểm tra quá nhiều lần. Vui lòng chờ một lát rồi thử lại.",
    "dataDeletion.rateLimitedWait":
      "Bạn đã kiểm tra quá nhiều lần. Vui lòng thử lại sau {seconds} giây.",
    "dataDeletion.busy": "Hệ thống đang bận. Vui lòng thử lại sau giây lát.",
    "dataDeletion.retry": "Thử lại",
    "dataDeletion.guideTitle": "Cách yêu cầu xóa dữ liệu",
    "dataDeletion.guideFacebookTitle": "Xóa dữ liệu TutorHub nhận từ Facebook",
    "dataDeletion.guideFacebook":
      "Trên Facebook, mở Cài đặt và quyền riêng tư → Cài đặt → Ứng dụng và trang web, chọn TutorHub rồi chọn Gỡ và yêu cầu xóa dữ liệu. Facebook sẽ gửi yêu cầu tới TutorHub và cho bạn một mã xác nhận để tra cứu tại trang này.",
    "dataDeletion.guideFacebookEffect":
      "TutorHub xóa mã định danh và thông tin hồ sơ mà Facebook cung cấp, đồng thời đăng xuất các phiên đăng nhập qua Facebook. Tài khoản TutorHub và email bạn đã tự xác minh vẫn được giữ; bạn có thể đăng nhập lại bằng email đó.",
    "dataDeletion.guideAccountTitle": "Xóa tài khoản TutorHub",
    "dataDeletion.guideAccount":
      "Để xóa toàn bộ tài khoản TutorHub và dữ liệu bạn đã cung cấp, hãy gửi yêu cầu qua kênh liên hệ nêu trong Chính sách quyền riêng tư.",
    "dataDeletion.guideNote":
      "Trang này chỉ hiển thị trạng thái của yêu cầu, không hiển thị dữ liệu cá nhân.",
    "dataDeletion.backToSignIn": "Về trang đăng nhập",
    "classInvitation.title": "Tham gia lớp học",
    "classInvitation.description":
      "Liên kết bảo mật này cho phép bạn tham gia một lớp trong workspace đang hoạt động.",
    "classInvitation.checkingSession": "Đang kiểm tra phiên đăng nhập",
    "classInvitation.signInDescription":
      "Đăng nhập trước khi tham gia lớp. Vì lý do bảo mật, hãy mở lại liên kết sau khi đăng nhập.",
    "classInvitation.signInAction": "Đăng nhập TutorHub",
    "classInvitation.reopenLink":
      "TutorHub không lưu mã mời trong trình duyệt hoặc đưa mã vào URL đăng nhập.",
    "classInvitation.workspaceRequired":
      "Hãy chọn workspace phù hợp, sau đó mở lại liên kết mời.",
    "classInvitation.joinAction": "Tham gia lớp",
    "classInvitation.joining": "Đang tham gia...",
    "classInvitation.retryJoin": "Thử tham gia lại",
    "classInvitation.openDialog": "Tham gia bằng mã",
    "classInvitation.closeDialog": "Đóng biểu mẫu tham gia lớp",
    "classInvitation.tokenLabel": "Mã hoặc liên kết tham gia",
    "classInvitation.tokenHint":
      "Dán mã bắt đầu bằng thciv1_ hoặc liên kết TutorHub có mã trong phần #token. Mã chỉ được gửi trong nội dung yêu cầu và không được lưu trong trình duyệt.",
    "classInvitation.tokenPlaceholder": "thciv1_… hoặc liên kết tham gia",
    "classInvitation.tokenValidation":
      "Mã hoặc liên kết tham gia chưa đúng định dạng.",
    "classInvitation.joinedSuccess": "Đã tham gia lớp {title}.",
    "classInvitation.openJoinedClass": "Mở lớp vừa tham gia",
    "classInvitation.sessionExpired":
      "Phiên đăng nhập đã hết hạn. Hãy đăng nhập rồi mở lại liên kết.",
    "classInvitation.forbidden":
      "Workspace hiện tại không cho phép bạn dùng liên kết này.",
    "classInvitation.rateLimited":
      "Bạn đã thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.",
    "classInvitation.joinError":
      "Chưa thể tham gia lớp. Hãy kiểm tra kết nối rồi thử lại.",
    "classInvitation.unavailableTitle": "Liên kết tham gia không khả dụng",
    "classInvitation.unavailableDescription":
      "Liên kết không hợp lệ, đã hết hạn, bị thu hồi, đã hết lượt hoặc lớp không còn hoạt động.",
    "classInvitation.offlineDescription":
      "Kết nối Internet để kiểm tra và tham gia lớp học.",
    "classRoster.title": "Danh sách lớp",
    "classRoster.description":
      "Tìm thành viên, xem vai trò và quản lý quyền trong phạm vi lớp học.",
    "classRoster.loadedCount": "Đã tải {count} thành viên",
    "classRoster.archivedNotice":
      "Lớp đã lưu trữ: danh sách vẫn xem được nhưng mọi thay đổi đều bị khóa.",
    "classRoster.searchLabel": "Tìm thành viên",
    "classRoster.searchPlaceholder": "Tên hiển thị hoặc email",
    "classRoster.searchAction": "Tìm kiếm",
    "classRoster.statusFilter": "Lọc theo trạng thái",
    "classRoster.statusAll": "Tất cả trạng thái",
    "classRoster.statusInvited": "Đã mời",
    "classRoster.statusActive": "Đang hoạt động",
    "classRoster.statusSuspended": "Tạm đình chỉ",
    "classRoster.statusLeft": "Đã rời lớp",
    "classRoster.statusRemoved": "Đã xóa",
    "classRoster.roleOwner": "Chủ lớp",
    "classRoster.roleCoTeacher": "Đồng giảng viên",
    "classRoster.roleTeachingAssistant": "Trợ giảng",
    "classRoster.roleStudent": "Học viên",
    "classRoster.loading": "Đang tải danh sách lớp",
    "classRoster.errorTitle": "Chưa thể tải danh sách lớp",
    "classRoster.errorDescription":
      "Hãy thử lại; dữ liệu đã tải trước đó sẽ không được dùng để quyết định quyền.",
    "classRoster.forbiddenTitle": "Bạn không còn quyền xem danh sách lớp",
    "classRoster.forbiddenDescription":
      "Quyền quản lý enrollment của bạn đã thay đổi.",
    "classRoster.pinnedOwner": "Chủ lớp được ghim",
    "classRoster.emptyTitle": "Chưa có thành viên enrollment",
    "classRoster.emptyDescription":
      "Chủ lớp được hiển thị riêng; hãy thêm học viên hoặc tạo liên kết tham gia.",
    "classRoster.filteredEmptyDescription":
      "Không có thành viên nào khớp từ khóa và trạng thái hiện tại.",
    "classRoster.bulkTitle": "Thao tác hàng loạt",
    "classRoster.selectedCount": "Đã chọn {count}/50",
    "classRoster.bulkActionLabel": "Chọn thao tác hàng loạt",
    "classRoster.assignCoTeacher": "Gán đồng giảng viên",
    "classRoster.assignTeachingAssistant": "Gán trợ giảng",
    "classRoster.assignStudent": "Gán học viên",
    "classRoster.suspendAction": "Tạm đình chỉ",
    "classRoster.removeAction": "Xóa khỏi lớp",
    "classRoster.applyBulk": "Áp dụng",
    "classRoster.selectionLimit": "Đã đạt giới hạn 50 thành viên mỗi lần.",
    "classRoster.selectColumn": "Chọn",
    "classRoster.memberColumn": "Thành viên",
    "classRoster.roleColumn": "Vai trò lớp",
    "classRoster.statusColumn": "Trạng thái",
    "classRoster.actionsColumn": "Thao tác",
    "classRoster.selectMember": "Chọn {name}",
    "classRoster.changeRoleFor": "Đổi vai trò lớp của {name}",
    "classRoster.noActions": "Không có thao tác hợp lệ",
    "classRoster.loadMore": "Tải thêm",
    "classRoster.loadingMore": "Đang tải thêm...",
    "classRoster.loadMoreError": "Chưa thể tải trang tiếp theo.",
    "classRoster.confirmTitle": "Xác nhận thay đổi danh sách lớp",
    "classRoster.confirmSingle": "Áp dụng “{action}” cho {name}?",
    "classRoster.confirmBulk": "Áp dụng “{action}” cho {count} thành viên?",
    "classRoster.confirmAction": "Xác nhận",
    "classRoster.cancelAction": "Hủy",
    "classRoster.closeDialog": "Đóng cửa sổ xác nhận danh sách lớp",
    "classRoster.applying": "Đang áp dụng...",
    "classRoster.roleUpdated": "Đã cập nhật vai trò lớp.",
    "classRoster.unchanged": "Vai trò đã ở trạng thái yêu cầu.",
    "classRoster.bulkResult":
      "Kết quả: {updated} cập nhật, {unchanged} không đổi, {failed} thất bại.",
    "classRoster.mutationForbidden":
      "Bạn không còn quyền thực hiện thay đổi này.",
    "classRoster.mutationNotFound":
      "Thành viên không còn tồn tại trong phạm vi lớp hiện tại.",
    "classRoster.mutationConflict":
      "Vai trò hoặc trạng thái đã thay đổi. Danh sách sẽ được tải lại.",
    "classRoster.mutationError":
      "Chưa thể hoàn tất thao tác. Danh sách sẽ được tải lại trước khi thử lại.",
    "classEnrollment.title": "Thành viên và mã mời",
    "classEnrollment.description":
      "Thêm học viên đang có trong workspace hoặc tạo liên kết tham gia có giới hạn.",
    "classEnrollment.inactiveDescription":
      "Kích hoạt lớp để thêm học viên hoặc tạo mã mời mới.",
    "classEnrollment.directTitle": "Thêm học viên trực tiếp",
    "classEnrollment.directDescription":
      "Nhập email của một thành viên đang hoạt động trong workspace.",
    "classEnrollment.emailLabel": "Email thành viên",
    "classEnrollment.emailValidation": "Hãy nhập một địa chỉ email hợp lệ.",
    "classEnrollment.enrollAction": "Thêm vào lớp",
    "classEnrollment.enrolling": "Đang thêm...",
    "classEnrollment.enrollSuccess": "Đã thêm học viên vào lớp.",
    "classEnrollment.inviteTitle": "Liên kết tham gia",
    "classEnrollment.inviteDescription":
      "Mỗi liên kết có thời hạn và số lượt sử dụng hữu hạn.",
    "classEnrollment.createAction": "Tạo liên kết",
    "classEnrollment.createTitle": "Tạo liên kết tham gia lớp",
    "classEnrollment.createDescription":
      "TutorHub chỉ hiển thị liên kết đầy đủ một lần sau khi tạo.",
    "classEnrollment.ttlLabel": "Thời hạn",
    "classEnrollment.ttlOneDay": "1 ngày",
    "classEnrollment.ttlSevenDays": "7 ngày",
    "classEnrollment.ttlThirtyDays": "30 ngày",
    "classEnrollment.usageLabel": "Số lượt sử dụng tối đa",
    "classEnrollment.usageValidation": "Số lượt phải từ 1 đến 1.000.",
    "classEnrollment.createConfirm": "Tạo liên kết",
    "classEnrollment.creating": "Đang tạo...",
    "classEnrollment.createSuccess":
      "Liên kết đã được tạo. Hãy sao chép trước khi đóng cửa sổ.",
    "classEnrollment.linkLabel":
      "Liên kết tham gia (chỉ hiển thị trong lần này)",
    "classEnrollment.copyAction": "Sao chép liên kết",
    "classEnrollment.copySuccess": "Đã sao chép liên kết.",
    "classEnrollment.copyManual":
      "Không thể sao chép tự động. Liên kết đã được chọn để bạn sao chép thủ công.",
    "classEnrollment.listLoading": "Đang tải mã mời",
    "classEnrollment.listEmptyTitle": "Chưa có liên kết tham gia",
    "classEnrollment.listEmptyDescription":
      "Tạo liên kết đầu tiên khi cần mời học viên vào lớp.",
    "classEnrollment.listErrorTitle": "Chưa thể tải mã mời",
    "classEnrollment.listErrorDescription":
      "Kiểm tra kết nối hoặc quyền truy cập rồi thử lại.",
    "classEnrollment.listForbiddenTitle": "Bạn không còn quyền quản lý lớp",
    "classEnrollment.listForbiddenDescription":
      "Quyền quản lý thành viên của lớp đã thay đổi.",
    "classEnrollment.statusActive": "Đang hoạt động",
    "classEnrollment.statusExhausted": "Đã hết lượt",
    "classEnrollment.statusExpired": "Đã hết hạn",
    "classEnrollment.statusRevoked": "Đã thu hồi",
    "classEnrollment.usageCount": "Đã dùng {used}/{limit} lượt",
    "classEnrollment.expiresLabel": "Hết hạn:",
    "classEnrollment.revokeAction": "Thu hồi",
    "classEnrollment.revokeCodeAction":
      "Thu hồi liên kết hết hạn lúc {expires}",
    "classEnrollment.revokeConfirmTitle": "Thu hồi liên kết?",
    "classEnrollment.revokeConfirmDescription":
      "Học viên chưa tham gia sẽ không thể tiếp tục dùng liên kết này.",
    "classEnrollment.revokeConfirm": "Xác nhận thu hồi",
    "classEnrollment.revoking": "Đang thu hồi...",
    "classEnrollment.revokeSuccess": "Đã thu hồi liên kết tham gia.",
    "classEnrollment.cancelAction": "Hủy",
    "classEnrollment.closeDialog": "Đóng cửa sổ quản lý liên kết",
    "classEnrollment.mutationForbidden":
      "Bạn không còn quyền quản lý thành viên của lớp.",
    "classEnrollment.mutationConflict":
      "Trạng thái lớp, học viên hoặc mã mời đã thay đổi. Hãy tải lại.",
    "classEnrollment.mutationNotFound":
      "Không tìm thấy thành viên hoặc mã mời trong lớp hiện tại.",
    "classEnrollment.mutationRateLimited":
      "Bạn đã thao tác quá nhanh. Hãy đợi rồi thử lại.",
    "classEnrollment.mutationError": "Chưa thể hoàn tất thao tác. Hãy thử lại.",
    "classEnrollment.leaveAction": "Rời lớp",
    "classEnrollment.leaveTitle": "Rời lớp học?",
    "classEnrollment.leaveDescription":
      "Lớp sẽ biến mất khỏi danh sách của bạn. Bạn cần liên kết còn hiệu lực hoặc giáo viên thêm lại để tham gia lại.",
    "classEnrollment.leaveConfirm": "Xác nhận rời lớp",
    "classEnrollment.leaving": "Đang rời lớp...",
    "classEnrollment.leaveForbidden":
      "Bạn không còn quyền rời lớp trong workspace hiện tại.",
    "classEnrollment.leaveNotFound":
      "Không tìm thấy enrollment đang hoạt động của bạn trong lớp.",
    "classEnrollment.leaveConflict":
      "Trạng thái enrollment đã thay đổi. Hãy tải lại lớp rồi thử lại.",
    "classEnrollment.leaveError": "Chưa thể rời lớp. Hãy thử lại.",
    "classroom.title": "Lớp học",
    "classroom.description":
      "Quản lý các lớp thuộc workspace đang hoạt động và mở thông tin chi tiết của từng lớp.",
    "classroom.createAction": "Tạo lớp học",
    "classroom.listTitle": "Danh sách lớp",
    "classroom.listDescription":
      "Dữ liệu được giới hạn theo workspace và quyền trong phiên hiện tại.",
    "classroom.loadingList": "Đang tải danh sách lớp",
    "classroom.loadingDetail": "Đang tải thông tin lớp học",
    "classroom.classCount": "Đã tải {count} lớp",
    "classroom.statusFilterLabel": "Lọc theo trạng thái",
    "classroom.statusFilterAll": "Tất cả trạng thái",
    "classroom.loadMore": "Tải thêm lớp",
    "classroom.loadingMore": "Đang tải thêm...",
    "classroom.loadMoreError":
      "Chưa thể tải trang tiếp theo. Danh sách hiện tại vẫn được giữ nguyên.",
    "classroom.createTitle": "Tạo lớp học mới",
    "classroom.createDescription":
      "Lớp được tạo ở trạng thái bản nháp trong workspace hiện tại.",
    "classroom.closeCreate": "Đóng biểu mẫu tạo lớp",
    "classroom.codeLabel": "Mã lớp",
    "classroom.codePlaceholder": "Ví dụ: SEC101",
    "classroom.codeHelp":
      "Dùng 3–32 chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.",
    "classroom.titleLabel": "Tên lớp",
    "classroom.titlePlaceholder": "Ví dụ: Lớp 11 - Tiếng Anh (3)",
    "classroom.timezoneLabel": "Múi giờ lớp học",
    "classroom.timezoneHelp": "Dùng tên múi giờ IANA, ví dụ Asia/Ho_Chi_Minh.",
    "classroom.descriptionLabel": "Mô tả",
    "classroom.descriptionPlaceholder":
      "Thông tin ngắn giúp thành viên nhận biết lớp học.",
    "classroom.codeError": "Mã lớp chưa đúng định dạng.",
    "classroom.titleError": "Tên lớp phải có từ 1 đến 200 ký tự.",
    "classroom.timezoneError": "Múi giờ chưa đúng định dạng IANA.",
    "classroom.descriptionError": "Mô tả không được vượt quá 4.000 ký tự.",
    "classroom.duplicateCodeError":
      "Mã lớp đã tồn tại trong workspace này. Hãy chọn mã khác.",
    "classroom.createForbiddenError":
      "Vai trò hiện tại không có quyền tạo lớp học.",
    "classroom.createError": "Chưa thể tạo lớp học. Hãy thử lại.",
    "classroom.cancelAction": "Hủy",
    "classroom.creating": "Đang tạo...",
    "classroom.createSubmit": "Tạo lớp",
    "classroom.emptyTitle": "Workspace chưa có lớp học",
    "classroom.emptyDescription":
      "Lớp đầu tiên sẽ xuất hiện tại đây sau khi được tạo.",
    "classroom.emptyFilteredTitle": "Không có lớp phù hợp bộ lọc",
    "classroom.emptyFilteredDescription":
      "Chọn trạng thái khác để xem các lớp còn lại trong workspace.",
    "classroom.createFirstAction": "Tạo lớp đầu tiên",
    "classroom.noDescription": "Chưa có mô tả",
    "classroom.statusDraft": "Bản nháp",
    "classroom.statusActive": "Đang hoạt động",
    "classroom.statusArchived": "Đã lưu trữ",
    "classroom.updatedShort": "Cập nhật {date}",
    "classroom.backToList": "← Danh sách lớp",
    "classFiles.title": "Tệp của lớp",
    "classFiles.description":
      "Tài liệu được giới hạn theo workspace và lớp hiện tại.",
    "classFiles.attachmentOnly": "Chỉ tải xuống an toàn",
    "classFiles.uploadUnavailableTitle": "Tải tệp lên đang tạm tắt",
    "classFiles.uploadUnavailableDescription":
      "TutorHub đang chờ hoàn tất quét an toàn trước khi mở tính năng này cho người dùng.",
    "classFiles.loadingAvailability": "Đang kiểm tra khả năng tải tệp lên...",
    "classFiles.availabilityErrorTitle":
      "Chưa thể xác nhận khả năng tải tệp lên",
    "classFiles.availabilityErrorDescription":
      "Danh sách tệp vẫn an toàn; hãy thử kiểm tra lại trước khi tải tệp mới.",
    "classFiles.chooseFile": "Chọn tệp",
    "classFiles.uploadAction": "Tải tệp lên",
    "classFiles.retryUpload": "Thử tải lại",
    "classFiles.uploading": "Đang tải tệp lên...",
    "classFiles.uploadError":
      "Không thể hoàn tất lượt tải này. Tệp đã chọn vẫn còn để bạn thử lại.",
    "classFiles.uploadedAwaitingProcessing":
      "Tệp đã được chuyển và đang chờ kiểm tra an toàn.",
    "classFiles.clearTransfer": "Xong",
    "classFiles.emptyTitle": "Lớp chưa có tệp",
    "classFiles.emptyDescription":
      "Tệp sẵn sàng và các lượt chuyển bạn được phép quản lý sẽ xuất hiện tại đây.",
    "classFiles.listLabel": "Danh sách tệp của lớp",
    "classFiles.downloadAction": "Tải xuống",
    "classFiles.downloading": "Đang chuẩn bị tải xuống...",
    "classFiles.downloadError":
      "Không thể chuẩn bị lượt tải xuống an toàn. Hãy thử lại.",
    "classFiles.loadMore": "Tải thêm tệp",
    "classFiles.loadingMore": "Đang tải thêm...",
    "classFiles.loading": "Đang tải tệp của lớp...",
    "classFiles.errorTitle": "Không thể tải danh sách tệp",
    "classFiles.errorDescription": "Hãy kiểm tra kết nối và thử lại.",
    "classFiles.forbiddenTitle": "Tệp của lớp không khả dụng",
    "classFiles.forbiddenDescription":
      "Phiên hiện tại không có quyền xem tệp trong lớp này.",
    "classFiles.storageDisabledTitle": "Tài liệu lớp đang tạm tắt",
    "classFiles.storageDisabledDescription":
      "Tính năng tải tài liệu hiện đang tạm tắt trên môi trường này.",
    "classFiles.status.pending": "Chờ tải lên",
    "classFiles.status.uploaded": "Chờ kiểm tra",
    "classFiles.status.processing": "Đang kiểm tra",
    "classFiles.status.ready": "Sẵn sàng",
    "classFiles.status.rejected": "Không được chấp nhận",
    "classFiles.phase.idle": "Chưa bắt đầu",
    "classFiles.phase.checksum": "Đang tính checksum",
    "classFiles.phase.reserving": "Đang giữ chỗ an toàn",
    "classFiles.phase.uploading": "Đang chuyển tệp",
    "classFiles.phase.finalizing": "Đang xác nhận lượt tải",
    "classFiles.phase.complete": "Đã chuyển xong",
    "classroom.informationTitle": "Thông tin lớp học",
    "classroom.workspaceLabel": "Workspace",
    "classroom.ownerLabel": "Người phụ trách",
    "classroom.ownerYou": "Bạn",
    "classroom.ownerMember": "Thành viên workspace",
    "classroom.createdLabel": "Ngày tạo",
    "classroom.updatedLabel": "Cập nhật gần nhất",
    "classroom.archivedLabel": "Ngày lưu trữ",
    "classroom.editTitle": "Chỉnh sửa lớp học",
    "classroom.editDescription":
      "Cập nhật thông tin lớp hoặc kích hoạt bản nháp. Thay đổi được bảo vệ bằng phiên bản dữ liệu.",
    "classroom.statusLabel": "Trạng thái lớp",
    "classroom.statusHelp":
      "Lớp đang hoạt động mới có thể cấp quyền vào phòng học trực tuyến.",
    "classroom.updateAction": "Lưu thay đổi",
    "classroom.updating": "Đang lưu...",
    "classroom.updateSuccess": "Đã cập nhật lớp học.",
    "classroom.updateConflict":
      "Lớp đã được thay đổi ở nơi khác. Tải bản mới nhất trước khi sửa tiếp.",
    "classroom.updateForbidden":
      "Phiên hiện tại không có quyền chỉnh sửa lớp này.",
    "classroom.updateError": "Chưa thể cập nhật lớp học. Hãy thử lại.",
    "classroom.reloadLatest": "Tải bản mới nhất",
    "classroom.archiveTitle": "Lưu trữ lớp học",
    "classroom.archiveDescription":
      "Đóng lớp khỏi hoạt động mới nhưng vẫn giữ danh sách thành viên và lịch sử.",
    "classroom.archiveAction": "Lưu trữ lớp",
    "classroom.archiveCloseLabel": "Đóng xác nhận lưu trữ lớp",
    "classroom.archiveConfirmTitle": "Xác nhận lưu trữ lớp",
    "classroom.archiveConfirmDescription":
      "Bạn sắp lưu trữ {name}. Thành viên sẽ không thể vào phòng học mới.",
    "classroom.archiveWarning":
      "Invite code mới và quyền vào LiveKit sẽ bị đóng cho đến khi lớp được khôi phục.",
    "classroom.archiveConfirmAction": "Xác nhận lưu trữ",
    "classroom.archiving": "Đang lưu trữ...",
    "classroom.archiveError": "Chưa thể lưu trữ lớp. Hãy thử lại.",
    "classroom.restoreTitle": "Khôi phục lớp học",
    "classroom.restoreDescription":
      "Mở lại lớp đã lưu trữ để tiếp tục chỉnh sửa và kích hoạt.",
    "classroom.restoreAction": "Khôi phục lớp",
    "classroom.restoreCloseLabel": "Đóng xác nhận khôi phục lớp",
    "classroom.restoreConfirmTitle": "Xác nhận khôi phục lớp",
    "classroom.restoreConfirmDescription":
      "Bạn sắp khôi phục {name} về trạng thái trước khi lưu trữ.",
    "classroom.restoreWarning":
      "Quyền vào phòng chỉ mở lại nếu lớp được khôi phục ở trạng thái đang hoạt động.",
    "classroom.restoreConfirmAction": "Xác nhận khôi phục",
    "classroom.restoring": "Đang khôi phục...",
    "classroom.restoreError": "Chưa thể khôi phục lớp. Hãy thử lại.",
    "classroom.lifecycleConflict":
      "Trạng thái lớp đã thay đổi. Hãy tải bản mới nhất.",
    "classroom.lifecycleForbidden":
      "Chỉ chủ lớp hoặc quản trị viên workspace được thực hiện thao tác này.",
    "classroom.forbiddenTitle": "Bạn chưa có quyền xem lớp học",
    "classroom.forbiddenDescription":
      "Quyền truy cập được xác định từ membership trong workspace hiện tại.",
    "classroom.notFoundTitle": "Không tìm thấy lớp học",
    "classroom.notFoundDescription":
      "Lớp không tồn tại hoặc không thuộc workspace đang hoạt động.",
    "classroom.errorTitle": "Chưa thể tải dữ liệu lớp học",
    "classroom.errorDescription":
      "Kiểm tra kết nối rồi thử lại. Nếu lỗi tiếp diễn, cần kiểm tra Core API.",
    "classroom.joinRoomAction": "Vào phòng học trực tuyến",
    "classroom.quickLaunch.start": "Vào phòng học ngay",
    "classroom.quickLaunch.join": "Tham gia phòng học",
    "classroom.quickLaunch.sessionTitle": "{title} — Buổi học trực tiếp",
    "classroom.quickLaunch.noLiveSession":
      "Giáo viên chưa mở phòng học trực tiếp cho lớp này.",
    "classroom.quickLaunch.schedulingUnavailable":
      "Chưa thể mở buổi học trực tiếp vì tính năng lên lịch đang tạm khóa trong workspace này.",
    "classroom.saveAsDraftLabel": "Lưu làm bản nháp (chưa mở lớp ngay)",
    "classroom.activateAction": "Kích hoạt lớp",
    "classroom.activateNowAction": "Kích hoạt lớp ngay",
    "classroom.activating": "Đang kích hoạt...",
    "classroom.activateError": "Chưa thể kích hoạt lớp. Hãy thử lại.",
    "classroom.activateQuotaError":
      "Workspace đã đạt giới hạn số lớp đang hoạt động. Hãy lưu trữ bớt lớp rồi thử lại.",
    "classroom.draftBannerTitle": "Lớp đang ở trạng thái bản nháp",
    "classroom.draftBannerDescription":
      "Học viên chưa thể tham gia và chưa mở được phòng học trực tiếp cho đến khi lớp được kích hoạt.",
    "classroom.viewDetails": "Chi tiết lớp",
    "classroom.tabsLabel": "Các mục của lớp học",
    "classroom.tab.sessions": "Buổi học",
    "classroom.tab.materials": "Tài liệu",
    "classroom.tab.members": "Thành viên",
    "classroom.tab.settings": "Cài đặt",
    "classroom.filterAll": "Tất cả",
    "classroom.filterPinned": "Đã ghim",
    "classroom.searchLabel": "Tìm lớp học",
    "classroom.searchPlaceholder": "Tìm lớp học...",
    "classroom.searchClear": "Xóa từ khóa tìm kiếm",
    "classroom.searchEmptyTitle": "Không tìm thấy lớp phù hợp",
    "classroom.searchEmptyDescription":
      "Thử từ khóa khác hoặc xóa từ khóa tìm kiếm.",
    "classroom.pinnedEmptyTitle": "Chưa ghim lớp nào",
    "classroom.pinnedEmptyDescription":
      "Mở menu ⋯ trên thẻ lớp và chọn Ghim để đưa lớp lên đầu danh sách.",
    "classroom.quickActions": "Thao tác nhanh",
    "classroom.quickJoinClass": "Tham gia lớp bằng mã",
    "classroom.quickJoinPublic": "Tham gia buổi học công khai",
    "classroom.quickCreatePublic": "Tạo buổi học công khai",
    "classroom.quickWorkspaceMembers": "Quản lý & mời thành viên workspace",
    "classroom.quickUnavailable": "Chưa khả dụng trong workspace này",
    "classroom.cardOptions": "Tùy chọn lớp {title}",
    "classroom.pin": "Ghim",
    "classroom.unpin": "Bỏ ghim",
    "classroom.pinnedBadge": "Đã ghim",
    "classroom.inviteMembers": "Mời thành viên",
    "classroom.openSettings": "Cài đặt lớp",
    "classroom.yourRole": "Vai trò của bạn: {role}",
    "classroom.coverLabel": "Ảnh bìa lớp học",
    "classroom.coverChange": "Đổi ảnh bìa",
    "classroom.coverDialogTitle": "Chọn ảnh bìa cho lớp",
    "classroom.coverDialogDescription":
      "Ảnh bìa chỉ lưu trên thiết bị này và chỉ hiển thị với bạn.",
    "classroom.coverReset": "Dùng ảnh mặc định",
    "classroom.coverDone": "Xong",
    "classroom.coverClose": "Đóng hộp thoại chọn ảnh bìa",
    "classroom.cover.starry-night": "Bầu trời sao",
    "classroom.cover.pastel-dawn": "Bình minh pastel",
    "classroom.cover.alpine-lake": "Hồ núi ngọc lục bảo",
    "classroom.cover.golden-horizon": "Chân trời vàng",
    "classroom.cover.misty-pine": "Rừng thông sương mù",
    "classroom.cover.minimal-studio": "Phòng học tối giản",
    "classroom.cover.coral-bay": "Vịnh san hô",
    "classroom.cover.lilac-dusk": "Hoàng hôn tím",
    "classroom.advancedOptions": "Tùy chọn nâng cao",
    "classroom.codeAutoHint": "Tự tạo từ tên lớp: {code}",
    "classroom.railLabel": "Thông tin nhanh của lớp",
    "classroom.railMembersCount": "{count} người",
    "classroom.railMembersCountMore": "{count}+ người",
    "classroom.railMembersOpen": "Xem tất cả thành viên",
    "classroom.railInvite": "Mời thành viên vào lớp",
    "classroom.railMembersError": "Chưa tải được danh sách thành viên.",
    "classroom.railMembersEmpty": "Lớp chưa có học viên.",
    "classroom.railInfo": "Thông tin lớp",
    "classroom.railStatus": "Trạng thái",
    "classroom.railCode": "Mã lớp",
    "classroom.copyCode": "Sao chép mã lớp",
    "classroom.codeCopied": "Đã sao chép mã lớp.",
    "classroom.codeCopyManual":
      "Không truy cập được bộ nhớ tạm; hãy chọn và sao chép mã thủ công.",
    "classroom.archivedBannerTitle": "Lớp đã được lưu trữ",
    "classroom.archivedBannerDescription":
      "Lớp chỉ còn để xem lại. Khôi phục lớp trong mục Cài đặt nếu cần dạy tiếp.",
    "classSession.title": "Lịch buổi học",
    "classSession.description":
      "Các buổi học một lần của lớp, hiển thị theo múi giờ của bạn.",
    "classSession.scheduleAction": "Lên lịch buổi học",
    "classSession.loading": "Đang tải lịch buổi học",
    "classSession.emptyTitle": "Chưa có buổi học nào",
    "classSession.emptyDescription":
      "Khi được lên lịch, buổi học sẽ xuất hiện ở đây.",
    "classSession.loadErrorTitle": "Chưa thể tải lịch buổi học",
    "classSession.loadErrorDescription":
      "Kiểm tra kết nối rồi thử lại. Dữ liệu cũ sẽ không được giữ nếu quyền truy cập đã thay đổi.",
    "classSession.forbiddenTitle": "Bạn chưa có quyền xem lịch lớp",
    "classSession.forbiddenDescription":
      "Chỉ thành viên đang hoạt động của lớp mới có thể xem các buổi học.",
    "classSession.notFoundTitle": "Không tìm thấy lịch lớp",
    "classSession.notFoundDescription":
      "Lớp hoặc lịch buổi học không còn thuộc workspace hiện tại.",
    "classSession.createTitle": "Lên lịch buổi học",
    "classSession.editTitle": "Chỉnh sửa buổi học",
    "classSession.editAction": "Sửa buổi học",
    "classSession.formDescription":
      "Thời gian phải có offset RFC3339 khớp với múi giờ IANA đã chọn.",
    "classSession.titleLabel": "Tên buổi học",
    "classSession.descriptionLabel": "Mô tả",
    "classSession.startsAtLabel": "Bắt đầu",
    "classSession.endsAtLabel": "Kết thúc",
    "classSession.timezoneLabel": "Múi giờ",
    "classSession.overlapLabel": "Khi giờ bị lặp",
    "classSession.overlapEarlier": "Chọn lần xuất hiện sớm hơn",
    "classSession.overlapLater": "Chọn lần xuất hiện muộn hơn",
    "classSession.save": "Lưu buổi học",
    "classSession.saving": "Đang lưu...",
    "classSession.cancel": "Hủy",
    "classSession.cancelAction": "Hủy buổi học",
    "classSession.cancelConfirmTitle": "Hủy buổi học này?",
    "classSession.cancelConfirmDescription":
      "Buổi học vẫn hiển thị trong lịch sử nhưng không còn có thể chỉnh sửa.",
    "classSession.cancelConfirm": "Xác nhận hủy",
    "classSession.cancelling": "Đang hủy...",
    "classSession.cancelled": "Đã hủy",
    "classSession.live": "Đang diễn ra",
    "classSession.ended": "Đã kết thúc",
    "classSession.scheduled": "Đã lên lịch",
    "classSession.updated": "Đã cập nhật buổi học.",
    "classSession.created": "Đã lên lịch buổi học.",
    "classSession.cancelledSuccess": "Đã hủy buổi học.",
    "classSession.timeGap":
      "Giờ này nằm trong khoảng chuyển giờ mùa hè và không tồn tại.",
    "classSession.timeOverlap":
      "Giờ này bị lặp. Hãy chọn lần xuất hiện sớm hơn hoặc muộn hơn.",
    "classSession.invalidRange":
      "Thời gian kết thúc phải sau thời gian bắt đầu.",
    "classSession.formError":
      "Chưa thể lưu buổi học. Hãy kiểm tra lại dữ liệu.",
    "classSession.conflict":
      "Buổi học đã được người khác cập nhật. Hãy tải bản mới nhất rồi thử lại.",
    "classSession.scheduleConflict":
      "Lớp này đã có một buổi học trùng thời gian. Hãy chọn khung giờ khác.",
    "classSession.mutationForbidden":
      "Bạn không có quyền thay đổi buổi học này.",
    "classSession.loadMore": "Tải thêm buổi học",
    "classSession.loadingMore": "Đang tải thêm...",
    "classSession.loadMoreError": "Chưa thể tải thêm buổi học.",
    "classSession.viewerTime": "Theo múi giờ của bạn",
    "classSession.classTime": "Theo múi giờ lớp: {timezone}",
    "classSession.closeDialog": "Đóng biểu mẫu buổi học",
    "classSession.filterLabel": "Lọc buổi học",
    "classSession.filterAll": "Tất cả",
    "classSession.filterUpcoming": "Sắp diễn ra & Đang mở",
    "classSession.filterEnded": "Đã kết thúc",
    "classSession.sortNewest":
      "Đang xếp mới nhất trước. Đổi sang sớm nhất trước",
    "classSession.sortOldest":
      "Đang xếp sớm nhất trước. Đổi sang mới nhất trước",
    "classSession.filteredEmpty": "Không có buổi học nào trong bộ lọc này.",
    "classSession.durationMinutes": "{minutes} phút",
    "classSession.quickActionsLabel": "Lối tắt của lớp",
    "classSession.quickScheduleTitle": "Lên lịch buổi học mới",
    "classSession.quickScheduleDescription":
      "Chọn thời gian, múi giờ và mở phòng học đúng giờ.",
    "classSession.quickCalendarTitle": "Xem lịch học của bạn",
    "classSession.quickCalendarDescription":
      "Theo dõi mọi buổi học sắp tới trên trang Lịch.",
    "classSession.quickMaterialsTitle": "Mở kho tài liệu lớp",
    "classSession.quickMaterialsDescription":
      "Bài giảng, tệp chia sẻ và tài liệu học tập của lớp.",
    "publicSession.createTitle": "Tạo buổi học công khai",
    "publicSession.createDescription":
      "Mở nhanh một buổi học trực tuyến không gắn với lớp nào.",
    "publicSession.close": "Đóng biểu mẫu buổi học công khai",
    "publicSession.defaultTitle": "Buổi học công khai của {name}",
    "publicSession.titleLabel": "Tên buổi học",
    "publicSession.startLabel": "Thời gian bắt đầu",
    "publicSession.startNow": "Ngay bây giờ",
    "publicSession.startScheduled": "Hẹn giờ",
    "publicSession.startAtLabel": "Bắt đầu lúc ({timezone})",
    "publicSession.durationLabel": "Thời lượng buổi học",
    "publicSession.durationOption": "{minutes} phút",
    "publicSession.organizerLabel": "Người tổ chức",
    "publicSession.previewLabel": "Khả năng phòng học trong workspace này",
    "publicSession.featureMedia": "Âm thanh & hình ảnh trực tiếp",
    "publicSession.featureWhiteboard": "Bảng trắng cộng tác",
    "publicSession.featurePdf": "Trình chiếu PDF",
    "publicSession.featureCode": "Trình soạn mã",
    "publicSession.featureOn": "Đang bật",
    "publicSession.featureOff": "Chưa bật",
    "publicSession.submitNow": "Tạo và vào phòng",
    "publicSession.submitScheduled": "Tạo buổi học",
    "publicSession.submitting": "Đang tạo...",
    "publicSession.titleError": "Tên buổi học phải có từ 1 đến 200 ký tự.",
    "publicSession.timeError": "Hãy chọn thời gian bắt đầu hợp lệ.",
    "publicSession.createError":
      "Chưa thể tạo buổi học công khai. Hãy thử lại.",
    "publicSession.forbidden":
      "Bạn không có quyền tạo buổi học trong workspace này.",
    "publicSession.launchError":
      "Đã tạo buổi học nhưng chưa mở được phòng. Bạn có thể mở lại từ “Tham gia buổi học công khai”.",
    "publicSession.createdTitle": "Đã tạo buổi học công khai",
    "publicSession.createdDescription":
      "Đến giờ học, mở phòng từ “Tham gia buổi học công khai” rồi mời người tham gia ngay tại phòng chờ.",
    "publicSession.mediaOff":
      "Phòng học trực tuyến chưa bật trong workspace này; buổi học vẫn được lưu để bạn theo dõi.",
    "publicSession.codeLabel": "Mã buổi học",
    "publicSession.copyDetails": "Sao chép thông tin buổi học",
    "publicSession.copied": "Đã sao chép thông tin buổi học.",
    "publicSession.copyManual":
      "Không truy cập được bộ nhớ tạm; hãy chọn và sao chép thủ công.",
    "publicSession.shareText": "{title} · {time} · Mã buổi học: {code}",
    "publicSession.openRoomNow": "Mở phòng ngay",
    "publicSession.done": "Xong",
    "publicSession.joinTitle": "Tham gia buổi học công khai",
    "publicSession.joinDescription":
      "Dán liên kết phòng chờ người tổ chức gửi, hoặc chọn một buổi học của bạn bên dưới.",
    "publicSession.joinClose": "Đóng hộp thoại tham gia buổi học công khai",
    "publicSession.joinInputLabel": "Liên kết phòng chờ hoặc mã buổi học",
    "publicSession.joinInputPlaceholder": "Dán liên kết hoặc mã...",
    "publicSession.joinAction": "Vào phòng",
    "publicSession.joinInvalid": "Liên kết hoặc mã chưa đúng định dạng.",
    "publicSession.joinNotFound":
      "Phòng của buổi học này chưa mở hoặc bạn chưa được mời.",
    "publicSession.joinError": "Chưa thể mở phòng. Hãy thử lại.",
    "publicSession.joinHint":
      "Chỉ người tổ chức và thành viên được mời mới vào được phòng của buổi học công khai.",
    "publicSession.listTitle": "Buổi học công khai của bạn",
    "publicSession.listLoading": "Đang tải buổi học công khai",
    "publicSession.listEmpty":
      "Bạn chưa có buổi học công khai nào sắp diễn ra.",
    "publicSession.listFiltered": "Không có buổi học khớp từ khóa.",
    "publicSession.listError": "Chưa tải được danh sách buổi học công khai.",
    "publicSession.listForbidden":
      "Bạn không có quyền xem buổi học công khai trong workspace này.",
    "publicSession.liveNow": "Đang diễn ra",
    "publicSession.mediaUnavailable":
      "Phòng học trực tuyến chưa bật trong workspace này.",
    "publicSession.bannerLabel": "Buổi học công khai",
    "publicSession.bannerLive": "Đang diễn ra: {title}",
    "publicSession.bannerSoon": "Sắp bắt đầu: {title}",
    "publicSession.bannerMore": "+{count} buổi khác",
    "publicSession.bannerViewAll": "Xem tất cả",
    "classInvite.title": "Mời thành viên vào lớp",
    "classInvite.description":
      "Thêm trực tiếp bằng email hoặc gửi liên kết mời vào lớp {title}.",
    "classInvite.close": "Đóng hộp thoại mời thành viên",
    "classInvite.add": "Thêm",
    "classInvite.linkTitle": "Liên kết mời vào lớp",
    "classInvite.linkDescription":
      "Ai có liên kết đều tham gia được cho tới khi hết hạn hoặc hết lượt dùng.",
    "classInvite.createLink": "Tạo liên kết mời",
    "classInvite.newLink": "Tạo liên kết khác",
    "classInvite.inactive": "Chỉ lớp đang hoạt động mới mời được thành viên.",
    "media.prejoin.backToClass": "← Quay lại lớp học",
    "media.prejoin.kicker": "Kiểm tra trước khi vào phòng",
    "media.prejoin.title": "Phòng học trực tuyến",
    "media.prejoin.description":
      "Kiểm tra camera, micro và loa trước khi kết nối. Thiết lập thiết bị không được lưu trên trình duyệt.",
    "media.prejoin.loadingClass": "Đang kiểm tra trạng thái lớp học",
    "media.prejoin.classError": "Chưa thể tải thông tin lớp học.",
    "media.prejoin.classInactive":
      "Chỉ lớp đang hoạt động mới có thể mở phòng học trực tuyến.",
    "media.prejoin.unsupported":
      "Trình duyệt này không cung cấp đầy đủ API camera và micro. Hãy dùng phiên bản Chrome, Edge, Firefox hoặc Safari mới.",
    "media.prejoin.camera": "Camera",
    "media.prejoin.microphone": "Micro",
    "media.prejoin.displayName": "Tên hiển thị",
    "media.prejoin.join": "Vào phòng học",
    "media.prejoin.joining": "Đang kết nối...",
    "media.prejoin.joinError":
      "Chưa thể cấp quyền vào phòng. Kiểm tra kết nối rồi thử lại.",
    "media.prejoin.invalidClass": "Đường dẫn lớp học không hợp lệ.",
    "media.prejoin.cannotJoin": "Chưa thể vào phòng học",
    "media.prejoin.checkTitle": "Kiểm tra nhanh",
    "media.prejoin.checkHeading": "Thiết bị và kết nối",
    "media.prejoin.checkCamera": "Hình ảnh camera hiển thị rõ và đúng chiều.",
    "media.prejoin.checkMicrophone": "Mức âm thanh thay đổi khi bạn nói.",
    "media.prejoin.checkNetwork": "Kết nối mạng ổn định trước khi bắt đầu.",
    "media.prejoin.speakerTest": "Thử loa",
    "media.prejoin.speakerPlaying": "Đang phát âm kiểm tra...",
    "media.prejoin.speakerError": "Trình duyệt chưa thể phát âm kiểm tra.",
    "media.prejoin.listenOnlyTitle": "Tham gia ở chế độ chỉ nghe",
    "media.prejoin.listenOnlyDescription":
      "Vai trò hiện tại có thể xem và nghe phòng học nhưng không được phát camera, micro hoặc chia sẻ màn hình.",
    "media.prejoin.unavailableTitle": "Phòng học chưa sẵn sàng",
    "media.p403.invalidSpace": "Đường dẫn không chứa MediaSpace hợp lệ.",
    "media.launch.start": "Bắt đầu phòng học",
    "media.launch.join": "Vào phòng học",
    "media.launch.opening": "Đang mở phòng học...",
    "media.launch.notReady": "Phòng học chưa được giáo viên mở.",
    "media.launch.error": "Chưa thể mở phòng học. Hãy thử lại.",
    "media.p403.loadingSpace": "Đang kiểm tra phòng học và quyền tham gia...",
    "media.p403.spaceUnavailable": "Không thể mở kiểm tra trước khi vào phòng",
    "media.p403.spaceUnavailableDescription":
      "MediaSpace không tồn tại hoặc không thuộc workspace hiện tại.",
    "media.p403.roomNotOpen":
      "Phòng chưa mở hoặc phiên media hiện tại đã kết thúc.",
    "media.p403.roomLocked": "Phòng đang khóa và không nhận lượt tham gia mới.",
    "media.p403.back": "← Về Trang chủ",
    "media.p403.backToClass": "← Quay lại lớp học",
    "media.p403.title": "Vào phòng học",
    "media.p403.previewLabel": "Bản xem trước camera cục bộ",
    "media.p403.inviteQuestion":
      "Bạn có muốn mọi người nhìn thấy và nghe thấy bạn trong buổi học?",
    "media.p403.allowDevices": "Cho phép micro và camera",
    "media.p403.stopPreview": "Tắt xem trước",
    "media.p403.deviceProblem": "Không thể dùng thiết bị đã chọn",
    "media.p403.join": "Tham gia",
    "media.p403.joining": "Đang vào…",
    "media.p403.permissionHint":
      "Trình duyệt sẽ hỏi quyền khi bạn bật thiết bị này.",
    "media.p403.permissionNeeded": "Cần cấp quyền",
    "media.p403.noDevice": "Không tìm thấy thiết bị",
    "media.p403.deviceControls": "Micro và camera",
    "media.p403.devicesLabel": "Chọn thiết bị",
    "media.p403.moreOptions": "Tùy chọn khác",
    "media.p403.noiseSuppression": "Lọc ồn",
    "media.p403.waitingTitle": "Đang chờ được cho vào",
    "media.p403.waitingDescription":
      "Giáo viên sẽ cho bạn vào lớp trong giây lát. Micro và camera chưa kết nối với lớp khi bạn đang chờ.",
    "media.p403.checkAdmission": "Kiểm tra trạng thái vào phòng",
    "media.p403.deviceReset":
      "Thiết bị đã chọn không còn khả dụng. TutorHub đã chuyển về thiết bị mặc định.",
    "media.p403.speaker": "Loa",
    "media.p403.systemDefault": "Loa mặc định",
    "media.p403.audioMode": "Chế độ âm thanh",
    "media.p403.speech": "Giọng nói",
    "media.p403.originalSound": "Âm thanh gốc",
    "media.p403.stopSpeaker": "Dừng thử loa",
    "media.p403.nameLabel": "Tên của bạn",
    "media.p403.rememberName": "Ghi nhớ tên của tôi cho các buổi học sau",
    "media.p403.nameSaveError": "Chưa lưu được tên mới. Hãy thử lại.",
    "media.p403.termsLead": "Bằng việc nhấn “Tham gia”, bạn đồng ý với ",
    "media.p403.termsOfService": "Điều khoản dịch vụ",
    "media.p403.termsJoin": " và ",
    "media.p403.privacyStatement": "Chính sách bảo mật",
    "media.p403.termsTail": " của chúng tôi.",
    "media.p403.providerUnavailable":
      "Dịch vụ media đang tạm thời không khả dụng.",
    "media.p403.featureDisabled":
      "Tính năng phòng học trực tuyến chưa được bật cho workspace này.",
    "media.p403.quotaExceeded": "Phòng đã đạt giới hạn người tham gia.",
    "media.p403.participantConflict":
      "Tài khoản này đang mở phòng học ở một tab hoặc thiết bị khác. Hãy đóng phiên còn lại hoặc đợi vài giây rồi thử lại.",
    "media.p403.rateLimited":
      "Bạn đã thử tham gia quá nhiều lần. Hãy chờ rồi thử lại.",
    "media.p403.leave": "Rời phòng",
    "media.p403.network.offline": "Thiết bị đang ngoại tuyến",
    "media.p403.speaker.idle": "Chưa kiểm tra",
    "media.p403.speaker.playing": "Đang phát âm thử",
    "media.p403.speaker.success": "Đã phát âm thử",
    "media.p403.speaker.blocked":
      "Trình duyệt đã chặn tự phát âm thanh; hãy thử lại.",
    "media.p403.speaker.unsupported":
      "Trình duyệt dùng loa mặc định của hệ thống.",
    "media.p403.speaker.failed": "Không thể phát âm thử.",
    "media.p403.error.media_permission_denied_or_blocked":
      "Quyền camera hoặc micro bị từ chối. Bạn vẫn có thể vào lớp mà không cần thiết bị.",
    "media.p403.error.media_device_not_found":
      "Không tìm thấy camera hoặc micro. Bạn vẫn có thể vào lớp mà không cần thiết bị.",
    "media.p403.error.media_device_busy_or_unreadable":
      "Thiết bị đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.",
    "media.p403.error.media_constraints_unavailable":
      "Thiết bị không hỗ trợ cấu hình đã chọn. TutorHub đã thử cấu hình mặc định.",
    "media.p403.error.media_probe_aborted": "Kiểm tra thiết bị đã bị hủy.",
    "media.p403.error.media_capture_unsupported_or_policy_blocked":
      "Trình duyệt hoặc chính sách hệ thống không cho phép thu media trên trang này.",
    "media.p403.error.audio_output_selection_unsupported":
      "Trình duyệt không hỗ trợ chọn loa; loa mặc định vẫn có thể dùng.",
    "media.p403.error.media_playback_blocked":
      "Trình duyệt đã chặn phát âm thử. Hãy chọn Thử loa lần nữa.",
    "media.p403.error.media_device_unknown":
      "Thiết bị gặp lỗi chưa xác định. Bạn vẫn có thể vào lớp mà không cần thiết bị.",
    "media.p404.refresh": "Làm mới",
    "media.p404.refreshing": "Đang làm mới...",
    "media.p404.reload": "Tải lại trạng thái",
    "media.p404.closeDialog": "Đóng hộp thoại",
    "media.p404.cancel": "Hủy",
    "media.p404.conflict":
      "Trạng thái phòng đã thay đổi. Hãy tải lại trước khi thử lại.",
    "media.p404.rateLimited":
      "Bạn đã thực hiện quá nhiều yêu cầu. Hãy chờ rồi thử lại.",
    "media.p404.unavailable": "Dịch vụ phòng chờ đang tạm thời không khả dụng.",
    "media.p404.commandError":
      "Không thể hoàn tất thao tác. Hãy tải lại và thử lại.",
    "media.p404.waiting.checking": "Đang kiểm tra...",
    "media.p404.waiting.cancel": "Rời hàng chờ",
    "media.p404.waiting.cancelling": "Đang rời hàng chờ...",
    "media.p404.waiting.cancelError":
      "Chưa thể rời hàng chờ. Hãy tải lại trạng thái rồi thử lại.",
    "media.p404.waiting.statusError":
      "Chưa thể cập nhật trạng thái. Bạn vẫn chưa kết nối tới nhà cung cấp media.",
    "media.p404.waiting.expiresAt": "Yêu cầu chờ sẽ hết hạn lúc {time}.",
    "media.p404.waiting.newRequest": "Tạo yêu cầu tham gia mới",
    "media.p404.waiting.checkAgain": "Kiểm tra lại",
    "media.p404.waiting.denied.title": "Yêu cầu tham gia đã bị từ chối",
    "media.p404.waiting.denied.description":
      "Bạn không thể yêu cầu tham gia lại phiên này cho tới khi người điều phối khôi phục quyền.",
    "media.p404.waiting.cancelled.title": "Bạn đã rời hàng chờ",
    "media.p404.waiting.cancelled.description":
      "Không có credential media nào được cấp. Bạn có thể tạo yêu cầu mới khi sẵn sàng.",
    "media.p404.waiting.timeout.title": "Yêu cầu tham gia đã hết hạn",
    "media.p404.waiting.timeout.description":
      "Thời gian chờ đã kết thúc mà không có credential. Tạo yêu cầu mới để thử lại.",
    "media.p404.waiting.meeting_ended.title": "Phiên học đã kết thúc",
    "media.p404.waiting.meeting_ended.description":
      "Phòng đã đóng trước khi yêu cầu của bạn được giải quyết.",
    "media.p404.waiting.provider_unavailable.title":
      "Dịch vụ media chưa khả dụng",
    "media.p404.waiting.provider_unavailable.description":
      "TutorHub chưa cấp credential. Hãy chờ một lúc rồi kiểm tra lại.",
    "media.p404.lobby.title": "Hàng chờ vào phòng",
    "media.p404.lobby.description":
      "Xem từng người đang xin vào lớp rồi chọn cho vào hoặc từ chối.",
    "media.p404.lobby.loading": "Đang tải hàng chờ",
    "media.p404.lobby.forbiddenTitle": "Không thể xem hàng chờ",
    "media.p404.lobby.forbiddenDescription":
      "Quyền điều phối của bạn không còn hiệu lực.",
    "media.p404.lobby.errorTitle": "Chưa thể tải hàng chờ",
    "media.p404.lobby.errorDescription":
      "Không thể xác nhận danh sách hiện tại. Hãy thử lại.",
    "media.p404.lobby.emptyTitle": "Không có ai đang chờ",
    "media.p404.lobby.emptyDescription":
      "Khi có người xin vào lớp, yêu cầu sẽ hiện ngay tại đây.",
    "media.p404.lobby.listLabel": "Người đang chờ được cho vào",
    "media.p404.lobby.waiting": "Đang chờ",
    "media.p404.lobby.admit": "Cho vào",
    "media.p404.lobby.deny": "Từ chối",
    "media.p404.lobby.admitNamed": "Cho {name} vào",
    "media.p404.lobby.denyNamed": "Từ chối {name}",
    "media.p404.lobby.resolving": "Đang cập nhật...",
    "media.p404.lobby.admitted": "Đã cho {name} vào.",
    "media.p404.lobby.denied": "Đã từ chối yêu cầu của {name}.",
    "media.p404.lobby.denyTitle": "Từ chối yêu cầu tham gia?",
    "media.p404.lobby.denyDescription":
      "{name} sẽ không thể yêu cầu lại cho tới khi được khôi phục rõ ràng.",
    "media.p404.lobby.confirmDeny": "Xác nhận từ chối",
    "media.p404.invites.title": "Thành viên được mời",
    "media.p404.invites.description":
      "Chỉ mời tài khoản đang hoạt động trong workspace. TutorHub không tạo liên kết công khai.",
    "media.p404.invites.emailLabel": "Email thành viên workspace",
    "media.p404.invites.emailPlaceholder": "ten@workspace.example",
    "media.p404.invites.invalidEmail": "Nhập một địa chỉ email hợp lệ.",
    "media.p404.invites.invite": "Mời thành viên",
    "media.p404.invites.inviting": "Đang mời...",
    "media.p404.invites.invited": "Đã cấp quyền tham gia cho {name}.",
    "media.p404.invites.loading": "Đang tải danh sách thành viên được mời",
    "media.p404.invites.forbiddenTitle": "Không thể quản lý lời mời",
    "media.p404.invites.forbiddenDescription":
      "Chỉ chủ sở hữu StudyMeeting hiện tại mới có thể quản lý danh sách này.",
    "media.p404.invites.errorTitle": "Chưa thể tải danh sách được mời",
    "media.p404.invites.errorDescription":
      "Không thể xác nhận các quyền tham gia hiện tại.",
    "media.p404.invites.emptyTitle": "Chưa mời thành viên nào",
    "media.p404.invites.emptyDescription":
      "Nhập email của một thành viên workspace để cấp quyền rõ ràng.",
    "media.p404.invites.listLabel": "Danh sách thành viên được mời",
    "media.p404.invites.active": "Đang có quyền",
    "media.p404.invites.revokedStatus": "Đã thu hồi",
    "media.p404.invites.revoke": "Thu hồi",
    "media.p404.invites.restore": "Khôi phục",
    "media.p404.invites.revokeNamed": "Thu hồi quyền của {name}",
    "media.p404.invites.restoreNamed": "Khôi phục quyền của {name}",
    "media.p404.invites.updating": "Đang cập nhật...",
    "media.p404.invites.revoked": "Đã thu hồi quyền của {name}.",
    "media.p404.invites.restored": "Đã khôi phục quyền của {name}.",
    "media.p404.invites.memberUnavailable":
      "Không thể mời tài khoản này. Hãy kiểm tra rằng đó là thành viên workspace đang hoạt động.",
    "media.p404.invites.revokeTitle": "Thu hồi quyền tham gia?",
    "media.p404.invites.revokeDescription":
      "{name} sẽ không thể tạo yêu cầu tham gia mới cho tới khi được khôi phục.",
    "media.p404.invites.confirmRevoke": "Xác nhận thu hồi",
    "media.room.title": "Phòng học TutorHub",
    "media.room.participantCount": "{count} người tham gia",
    "media.room.participantCountShort": "{count} người",
    "media.room.participantGrid": "Khu vực video người tham gia",
    "media.room.listenOnly": "Chế độ chỉ nghe",
    "media.room.connecting": "Đang kết nối",
    "media.room.connected": "Đã kết nối",
    "media.room.reconnecting": "Đang khôi phục kết nối",
    "media.room.disconnected": "Đã ngắt kết nối",
    "media.room.failed": "Kết nối thất bại",
    "media.room.connectionError":
      "Không thể kết nối tới phòng học. Hãy quay lại bước kiểm tra và thử lại.",
    "media.room.deviceError":
      "Camera hoặc micro không khả dụng. Kiểm tra quyền của trình duyệt và thiết bị đang dùng.",
    "media.room.enableAudio": "Bật âm thanh phòng học",
    "media.room.dismiss": "Đóng thông báo",
    "media.room.credentialMissing":
      "Thông tin kết nối đã hết hạn hoặc không còn trong bộ nhớ. TutorHub không lưu token phòng học trên trình duyệt.",
    "media.room.recoveryKicker": "Cần xác nhận lại thiết bị",
    "media.room.recoveryTitle": "Quay lại bước kiểm tra trước khi vào phòng",
    "media.room.returnToPrejoin": "Mở kiểm tra thiết bị",
    "media.room.disconnectedKicker": "Phiên phòng học đã kết thúc",
    "media.room.disconnectedTitle": "Bạn đã rời phòng học",
    "media.room.disconnectedDescription":
      "Bạn có thể vào lại bằng token mới hoặc quay về trang thông tin lớp.",
    "media.room.rejoin": "Vào lại phòng",
    "media.room.backToClass": "Quay về lớp học",
    "media.p409.reauthorizationRequired":
      "Kết nối đã kết thúc. TutorHub đang xác nhận lại quyền hiện tại trước khi cấp phiên mới.",
    "media.p409.participantRemoved":
      "Bạn đã được đưa khỏi phiên này. Token cũ đã bị xóa và không thể dùng để kết nối lại.",
    "media.p409.roomEnded":
      "Phiên media này đã kết thúc. Token cũ đã bị xóa; hãy chờ host phục hồi hoặc mở phiên mới.",
    "media.p409.duplicateIdentity":
      "Một kết nối khác đã thay thế phiên này. TutorHub không tự dùng lại token cũ.",
    "media.p409.recoveryTitle": "Phục hồi phiên media",
    "media.p410.title": "Chẩn đoán kết nối",
    "media.p410.privacy":
      "Bản xuất hỗ trợ 24 giờ đã được ẩn danh và không chứa token, thông tin thiết bị hay dữ liệu media.",
    "media.p410.load": "Tải chỉ số 24 giờ",
    "media.p410.loading": "Đang tải chỉ số",
    "media.p410.error": "Không thể tải chẩn đoán an toàn. Hãy thử lại.",
    "media.p410.joinSuccess": "Tỷ lệ vào phòng thành công",
    "media.p410.p95": "P95 tới khi có media",
    "media.p410.reconnect": "Kết nối lại thành công/thất bại",
    "media.p410.download": "Tải JSON đã ẩn danh",
    "media.p409.recoveryDescription":
      "Phiên provider gần nhất đã thất bại. Tạo một phiên phục hồi mới trong cùng phòng học.",
    "media.p409.recoveryRetryDescription":
      "Yêu cầu phục hồi đã được lưu nhưng provider chưa hội tụ. Thử lại cùng yêu cầu an toàn.",
    "media.p409.recoveryAction": "Tạo phiên phục hồi",
    "media.p409.recoveryRetry": "Thử lại phục hồi",
    "media.p409.recoveryPending": "Đang phục hồi…",
    "media.p405.toolbar": "Điều khiển phòng học",
    "media.p405.layoutGroup": "Chế độ bố cục",
    "media.p405.layoutGrid": "Lưới",
    "media.p405.layoutActiveSpeaker": "Người đang nói",
    "media.p405.layoutPresentation": "Trình bày",
    "media.p405.layoutMenu": "Bố cục",
    "media.p405.gridLabel": "Lưới video ổn định",
    "media.p405.stageLabel": "Sân khấu chính",
    "media.p405.railLabel": "Dải người tham gia",
    "media.p405.openParticipants": "Mở danh sách người tham gia",
    "media.p405.close": "Đóng",
    "media.p405.fullscreenEnter": "Toàn màn hình (Shift+F)",
    "media.p405.fullscreenExit": "Thoát toàn màn hình (Esc)",
    "media.p405.stageFocusOn": "Mở rộng sân khấu",
    "media.p405.stageFocusOff": "Hiện dải video",
    "media.p506.toolAutoOpened": "{title} đang được trình bày trên sân khấu.",
    "media.p405.previousPage": "Trang video trước",
    "media.p405.nextPage": "Trang video tiếp theo",
    "media.p405.page": "Trang {page} trên {pages}",
    "media.p405.pagination": "Điều hướng trang video",
    "media.p405.pin": "Ghim {name}",
    "media.p405.unpin": "Bỏ ghim {name}",
    "media.p405.microphoneOn": "Tắt micro",
    "media.p405.microphoneOff": "Bật micro",
    "media.p405.cameraOn": "Tắt camera",
    "media.p405.cameraOff": "Bật camera",
    "media.p405.shareStart": "Chia sẻ màn hình",
    "media.p405.shareStop": "Dừng chia sẻ màn hình",
    "media.p405.devices": "Thiết bị",
    "media.p405.microphoneDevice": "Micro đang dùng",
    "media.p405.cameraDevice": "Camera đang dùng",
    "media.p405.speakerDevice": "Loa đang dùng",
    "media.p405.defaultDevice": "Thiết bị mặc định",
    "media.p405.leave": "Rời phòng",
    "media.p405.leaveTitle": "Rời phòng học?",
    "media.p405.leaveDescription":
      "Camera, micro và chia sẻ màn hình của bạn sẽ dừng ngay.",
    "media.p405.leaveConfirm": "Rời phòng học",
    "media.p405.leaveCancel": "Ở lại",
    "media.p405.leaveOrEnd": "Rời hoặc kết thúc phòng",
    "media.p405.leaveOptions": "Tùy chọn rời phòng",
    "media.p405.noParticipants": "Chưa có video người tham gia để hiển thị.",
    "media.p405.subscribeRestricted":
      "Phiên này không được cấp quyền nhận media từ người tham gia khác.",
    "media.p405.listenOnlyDescription":
      "Bạn đang ở chế độ chỉ nghe; quyền phát camera và micro không được cấp.",
    "media.fx.title": "Nền và hiệu ứng",
    "media.fx.tabBackgrounds": "Phông nền",
    "media.fx.tabLighting": "Ánh sáng",
    "media.fx.tabsLabel": "Loại hiệu ứng",
    "media.fx.groupBlur": "Làm mờ & Cá nhân",
    "media.fx.groupSpaces": "Không gian học tập",
    "media.fx.none": "Không dùng",
    "media.fx.blurLight": "Làm mờ nhẹ",
    "media.fx.blurStrong": "Làm mờ mạnh",
    "media.fx.upload": "Tải ảnh lên",
    "media.fx.uploading": "Đang xử lý ảnh…",
    "media.fx.customImage": "Ảnh của bạn {index}",
    "media.fx.removeCustom": "Xóa ảnh của bạn {index}",
    "media.fx.customRemoved": "Đã xóa ảnh nền cá nhân.",
    "media.fx.customAdded": "Đã thêm và chọn ảnh nền cá nhân.",
    "media.fx.customPrivacy":
      "Ảnh tải lên được nén lại, xóa thông tin vị trí và chỉ lưu trên thiết bị này (tối đa {count} ảnh).",
    "media.fx.customUnavailable":
      "Trình duyệt này không cho lưu ảnh nền cá nhân.",
    "media.fx.error.unsupported_type": "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.",
    "media.fx.error.too_large": "Ảnh vượt quá 8 MB.",
    "media.fx.error.decode_failed": "Không đọc được ảnh này. Hãy thử ảnh khác.",
    "media.fx.error.limit_reached":
      "Đã đủ {count} ảnh. Xóa bớt một ảnh để tải ảnh mới.",
    "media.fx.error.storage_unavailable":
      "Không lưu được ảnh trên thiết bị này.",
    "media.fx.preset.academic-library": "Thư viện",
    "media.fx.preset.modern-classroom": "Phòng học",
    "media.fx.preset.nordic-study": "Góc Bắc Âu",
    "media.fx.preset.lecture-studio": "Giảng đường",
    "media.fx.preset.daylight-office": "Phòng nắng",
    "media.fx.preset.warm-lounge": "Phòng đọc",
    "media.fx.preset.botanical-calm": "Không gian xanh",
    "media.fx.brightnessLegend": "Độ sáng khuôn mặt",
    "media.fx.brightness.normal": "Mặc định",
    "media.fx.brightness.low_light": "Tăng sáng phòng tối",
    "media.fx.brightness.studio_bright": "Sáng rõ Studio",
    "media.fx.toneLegend": "Tông màu",
    "media.fx.tone.natural": "Tự nhiên",
    "media.fx.tone.warm": "Ấm dịu",
    "media.fx.tone.crisp": "Trong trẻo",
    "media.fx.lightingHint":
      "Chỉnh sáng nhẹ nhàng, không làm thay đổi khuôn mặt.",
    "media.fx.resetLighting": "Đặt lại mặc định",
    "media.fx.resetAll": "Tắt mọi hiệu ứng",
    "media.fx.cameraOff":
      "Máy ảnh đang tắt. Bạn vẫn có thể chọn hiệu ứng; máy ảnh chỉ bật khi bạn yêu cầu.",
    "media.fx.turnOnCamera": "Bật camera để xem thử",
    "media.fx.previewLabel": "Xem trước hiệu ứng",
    "media.fx.onDeviceHint":
      "Hiệu ứng được xử lý ngay trên thiết bị này; không khung hình nào được gửi tới máy chủ để xử lý.",
    "media.fx.status.loading": "Đang áp dụng hiệu ứng…",
    "media.fx.status.unsupported":
      "Thiết bị hoặc trình duyệt này chưa hỗ trợ hiệu ứng này; đang dùng camera gốc.",
    "media.fx.status.failed":
      "Không áp dụng được hiệu ứng; đang dùng camera gốc. Chọn lại để thử lần nữa.",
    "media.fx.status.overloaded":
      "Đã tắt hiệu ứng vì máy đang quá tải; đang dùng camera gốc. Chọn lại để thử lần nữa.",
    "media.fx.activeDescription": "Đang bật: {name}",
    "media.fx.short.low_light": "Tăng sáng",
    "media.fx.short.studio_bright": "Sáng Studio",
    "media.fx.short.warm": "Ấm dịu",
    "media.fx.short.crisp": "Trong trẻo",
    "media.fx.short.custom": "Ảnh của bạn",
    "media.fx.drawerDescription":
      "Thay đổi chỉ áp dụng cho camera của bạn và không che bảng trắng.",
    "media.fx.selfPreview": "Camera của bạn",
    "media.fx.drawerCameraOff":
      "Bật camera để xem trước hiệu ứng trên chính bạn.",
    "media.fx.close": "Đóng",
    "media.fx.done": "Xong",
    "media.fx.openEffects": "Nền và hiệu ứng",
    "media.p405.degradation.reduced-visible-video":
      "Mạng chưa ổn định. TutorHub đang hiển thị ít video hơn nhưng vẫn giữ âm thanh và điều khiển.",
    "media.p405.degradation.lower-remote-quality":
      "Chất lượng video từ xa đã được giảm để ưu tiên âm thanh và điều khiển phòng học.",
    "media.p405.degradation.stage-only-video":
      "Chỉ video chính được tiếp tục. Danh sách người tham gia, âm thanh và điều khiển vẫn hoạt động.",
    "media.p405.degradation.audio-only":
      "Video đang tạm dừng vì kết nối yếu. Âm thanh và điều khiển phòng học vẫn hoạt động.",
    "media.p405.deviceUpdateError":
      "Không thể đổi thiết bị hoặc trạng thái media. Hãy kiểm tra quyền trình duyệt và thử lại.",
    "media.p405.participantVideo": "Video của {name}",
    "media.p405.screenShare": "Màn hình được chia sẻ bởi {name}",
    "media.p405.participantFallback": "Người tham gia",
    "media.p406.loading": "Đang đồng bộ danh sách lớp...",
    "media.p406.refreshing": "Đang làm mới",
    "media.p406.loadError": "Chưa thể đồng bộ danh sách và tín hiệu lớp học.",
    "media.p406.retry": "Thử đồng bộ lại",
    "media.p406.openRoster": "Mở danh sách lớp học",
    "media.p406.openRosterWaiting":
      "Mở danh sách lớp học ({count} người đang chờ vào phòng)",
    "media.p406.lobbyWaiting": "{count} người đang chờ vào phòng",
    "media.p406.viewWaitingRoom": "Xem hàng chờ",
    "media.p406.rosterTitle": "Danh sách lớp học",
    "media.p406.rosterLabel": "Người tham gia theo thứ tự lớp học",
    "media.p406.rosterEmpty": "Chưa có người tham gia trong danh sách.",
    "media.p406.you": "Bạn",
    "media.p406.raiseHand": "Giơ tay",
    "media.p406.lowerOwnHand": "Hạ tay của bạn",
    "media.p406.raisedHand": "Đã giơ tay.",
    "media.p406.loweredOwnHand": "Đã hạ tay của bạn.",
    "media.p406.ownHandPosition": "Vị trí hàng đợi của bạn: {position}.",
    "media.p406.handQueuePosition": "Tay đang giơ, vị trí {position}",
    "media.p406.lowerNamedHand": "Hạ tay của {name}",
    "media.p406.lowerAllHands": "Hạ tất cả tay",
    "media.p406.loweredHand": "Đã hạ tay người tham gia.",
    "media.p406.loweredAllHands": "Đã hạ tất cả tay.",
    "media.p406.reactions": "Gửi reaction",
    "media.p406.reactionMenu": "Chọn reaction",
    "media.p406.reactionSent": "Đã gửi reaction.",
    "media.p406.reactionAnnouncement":
      "Có {count} reaction đang hiển thị trong lớp học.",
    "media.p406.reaction.thumbs_up": "Thích",
    "media.p406.reaction.clap": "Vỗ tay",
    "media.p406.reaction.heart": "Trái tim",
    "media.p406.reaction.celebrate": "Chúc mừng",
    "media.p406.reaction.laugh": "Cười",
    "media.p406.reaction.surprised": "Ngạc nhiên",
    "media.p406.role.host": "Chủ phòng",
    "media.p406.role.co_host": "Đồng chủ phòng",
    "media.p406.role.teaching_assistant": "Trợ giảng",
    "media.p406.role.attendee": "Người tham gia",
    "media.p406.connection.joining": "Đang vào phòng",
    "media.p406.connection.connected": "Đã kết nối",
    "media.p406.connection.reconnecting": "Đang kết nối lại",
    "media.p406.forbidden": "Quyền tín hiệu lớp học đã thay đổi.",
    "media.p406.conflict":
      "Danh sách lớp học đã thay đổi. Hãy thử lại sau khi đồng bộ.",
    "media.p406.rateLimited": "Bạn thao tác quá nhanh. Hãy thử lại sau.",
    "media.p406.actionError":
      "Chưa thể thực hiện thao tác lớp học. Hãy thử lại.",
    "media.people.title": "Người tham gia ({count})",
    "media.people.titlePlain": "Người tham gia",
    "media.people.search": "Tìm người",
    "media.people.clearSearch": "Xóa tìm kiếm",
    "media.people.noResultsTitle": "Không tìm thấy “{query}”",
    "media.people.noResultsDescription":
      "Kiểm tra lại tên hoặc thử gõ không dấu.",
    "media.people.syncing": "Đang đồng bộ…",
    "media.people.syncError": "Chưa đồng bộ được danh sách.",
    "media.people.retry": "Thử lại",
    "media.people.loading": "Đang tải danh sách người tham gia",
    "media.people.empty": "Chưa có ai trong lớp.",
    "media.people.inClass": "Trong lớp học",
    "media.people.staffGroup": "Giáo viên & người tổ chức",
    "media.people.studentGroup": "Học sinh",
    "media.people.everyoneGroup": "Người tham gia",
    "media.people.role.host": "Chủ phòng",
    "media.people.role.co_host": "Người đồng tổ chức",
    "media.people.role.teaching_assistant": "Trợ giảng",
    "media.people.connection.joining": "Đang vào…",
    "media.people.connection.reconnecting": "Đang kết nối lại…",
    "media.people.lowerHand": "Hạ tay",
    "media.people.moreActions": "Thao tác khác",
    "media.people.code.editing": "Đang được phép sửa Code",
    "media.people.code.grant": "Cho phép sửa Code (10 phút)",
    "media.people.code.revoke": "Thu hồi quyền sửa Code",
    "media.people.code.limitHint": "Đã đủ {max} học sinh đang sửa",
    "media.people.code.limitError": "Tối đa {max} học sinh được sửa cùng lúc",
    "media.people.code.failed":
      "Chưa cập nhật được quyền sửa Code. Hãy thử lại.",
    "media.people.code.menu": "Thao tác với {name}",
    "media.people.pdf.annotating": "Đang được phép vẽ lên Tài liệu",
    "media.people.pdf.grant": "Cho phép vẽ lên Tài liệu (10 phút)",
    "media.people.pdf.revoke": "Thu hồi quyền vẽ Tài liệu",
    "media.people.pdf.limitHint": "Đã đủ {max} học sinh đang vẽ",
    "media.people.pdf.limitError":
      "Tối đa {max} học sinh được vẽ lên Tài liệu cùng lúc",
    "media.people.pdf.failed":
      "Chưa cập nhật được quyền vẽ Tài liệu. Hãy thử lại.",
    "media.people.micOff": "Micro đang tắt",
    "media.people.speaking": "Đang nói",
    "media.people.lowerAll": "Hạ tất cả tay ({count})",
    "media.people.hostActions": "Thao tác của người chủ trì",
    "media.people.waitingSection": "Đang chờ vào lớp",
    "media.people.waitingGroup": "Đang chờ được cho phép",
    "media.people.admit": "Chấp nhận",
    "media.people.waitingMenu": "Thao tác khác cho {name}",
    "media.people.waitingAnnouncement":
      "Có người mới xin vào lớp. {count} người đang chờ.",
    "media.people.waitingLoading": "Đang tải hàng chờ",
    "media.p407.roomControls": "Điều khiển quản trị phòng học",
    "media.p407.lockRoom": "Khóa phòng",
    "media.p407.unlockRoom": "Mở khóa phòng",
    "media.p407.endRoom": "Kết thúc phòng",
    "media.p407.endTitle": "Kết thúc phòng học?",
    "media.p407.endDescription":
      "Phòng sẽ ngừng nhận credential mới và người tham gia sẽ bị ngắt kết nối sau khi nhà cung cấp xác nhận.",
    "media.p407.confirmEnd": "Xác nhận kết thúc",
    "media.p407.participantMenu": "Quản trị {name}",
    "media.p407.promoteCoHost": "Thăng cấp đồng chủ phòng",
    "media.p407.demoteCoHost": "Hạ quyền đồng chủ phòng",
    "media.p407.remoteMute": "Tắt micro từ xa",
    "media.p407.remove": "Mời ra khỏi phòng",
    "media.p407.removeTitle": "Mời người tham gia ra khỏi phòng?",
    "media.p407.removeDescription":
      "{name} sẽ bị ngắt kết nối và không thể vào lại cho tới khi quyền được khôi phục rõ ràng.",
    "media.p407.confirmRemove": "Xác nhận mời ra",
    "media.p407.cancel": "Hủy",
    "media.p407.submitting": "Đang gửi lệnh...",
    "media.p407.providerPending":
      "TutorHub đã chấp nhận lệnh và đang chờ nhà cung cấp xác nhận.",
    "media.p407.applied": "Thay đổi quản trị đã được xác nhận.",
    "media.p407.reconcileRequired":
      "Chưa thể xác nhận kết quả từ nhà cung cấp. Hãy đồng bộ lại trước khi tiếp tục.",
    "media.p407.error.forbidden": "Quyền quản trị phòng của bạn đã thay đổi.",
    "media.p407.error.conflict":
      "Trạng thái phòng hoặc người tham gia đã thay đổi. Hãy đồng bộ rồi thử lại.",
    "media.p407.error.rate_limited":
      "Bạn thao tác quá nhanh. Hãy chờ rồi thử lại.",
    "media.p407.error.provider_unavailable":
      "Nhà cung cấp media chưa sẵn sàng. Thay đổi chưa được xác nhận.",
    "media.p407.error.unknown":
      "Chưa thể thực hiện thao tác quản trị. Hãy thử lại.",
    "media.p408.openChat": "Mở trò chuyện trong phòng",
    "media.p408.title": "Trò chuyện trong phòng",
    "media.p408.loading": "Đang mở lịch sử trò chuyện bền vững",
    "media.p408.unavailableTitle": "Trò chuyện không khả dụng",
    "media.p408.unavailableDescription":
      "Phòng không tồn tại hoặc bạn không còn quyền xem lịch sử này.",
    "media.p408.forbiddenTitle": "Không thể mở trò chuyện",
    "media.p408.forbiddenDescription":
      "Quyền truy cập trò chuyện trong phòng của bạn đã thay đổi.",
    "media.p408.errorTitle": "Chưa thể mở trò chuyện",
    "media.p408.errorDescription":
      "Không thể xác nhận lịch sử phòng lúc này. Hãy thử lại.",
    "media.chat.subtitle":
      "Tin nhắn được lưu cho thành viên lớp · Đến: Mọi người",
    "media.chat.openWithUnread":
      "Mở trò chuyện trong phòng, {count} tin nhắn chưa đọc",
    "media.chat.hostSwitch": "Cho phép người tham gia gửi tin nhắn",
    "media.chat.hostSwitchHint":
      "Giáo viên và người đồng tổ chức luôn gửi được tin nhắn.",
    "media.chat.switchOnAnnouncement": "Người tham gia đã có thể gửi tin nhắn.",
    "media.chat.switchOffAnnouncement":
      "Đã tạm tắt gửi tin nhắn cho người tham gia.",
    "media.chat.switchFailed": "Chưa đổi được quyền gửi tin nhắn. Hãy thử lại.",
    "media.chat.readOnlyPaused":
      "Giáo viên đã tạm tắt gửi tin nhắn cho người tham gia.",
    "media.chat.readOnlyEnded":
      "Phòng học đã kết thúc — lịch sử trò chuyện ở chế độ chỉ đọc.",
    "media.chat.readOnlyGeneric":
      "Bạn có thể xem tin nhắn nhưng chưa thể gửi lúc này.",
    "media.chat.streamLabel": "Tin nhắn trong phòng",
    "media.chat.emptyTitle": "Chưa có tin nhắn nào",
    "media.chat.emptyHint":
      "Gửi lời chào, emoji, ảnh bài tập hoặc tài liệu cho cả lớp.",
    "media.chat.emptyReadOnly": "Tin nhắn của lớp sẽ hiện ở đây.",
    "media.chat.today": "Hôm nay",
    "media.chat.yesterday": "Hôm qua",
    "media.chat.loadOlder": "Tải tin nhắn cũ hơn",
    "media.chat.loadingOlder": "Đang tải tin nhắn cũ hơn…",
    "media.chat.you": "Bạn",
    "media.chat.edited": "(đã sửa)",
    "media.chat.deleted": "Tin nhắn đã được thu hồi",
    "media.chat.moderated": "Tin nhắn đã bị giáo viên gỡ",
    "media.chat.actionsLabel": "Thao tác với tin nhắn",
    "media.chat.delete": "Xóa",
    "media.chat.remove": "Gỡ tin nhắn",
    "media.chat.removedAnnouncement": "Đã gỡ tin nhắn.",
    "media.chat.recallExpired":
      "Chỉ có thể thu hồi tin nhắn trong vòng 24 giờ sau khi gửi.",
    "media.chat.moderationForbidden":
      "Chỉ giáo viên mới gỡ được tin nhắn của người khác.",
    "media.chat.replyRecalled": "Tin nhắn đã được thu hồi",
    "media.chat.replyModerated": "Tin nhắn đã bị giáo viên gỡ",
    "media.chat.replyPrefix": "Trả lời",
    "media.chat.copy": "Sao chép",
    "media.chat.copied": "Đã sao chép tin nhắn.",
    "media.chat.copyFailed": "Chưa sao chép được tin nhắn.",
    "media.chat.deletedAnnouncement": "Đã thu hồi tin nhắn.",
    "media.chat.deleteFailed": "Chưa thu hồi được tin nhắn. Hãy thử lại.",
    "media.chat.jumpToLatest": "Tin nhắn mới",
    "media.chat.placeholder": "Nhập tin nhắn...",
    "media.chat.composerLabel": "Nội dung tin nhắn",
    "media.chat.composerHint": "Enter để gửi, Shift+Enter để xuống dòng.",
    "media.chat.composerHintUpload":
      "Enter để gửi, Shift+Enter để xuống dòng. Có thể dán ảnh chụp màn hình hoặc kéo thả tệp vào ngăn trò chuyện.",
    "media.chat.counter": "{count}/{max}",
    "media.chat.send": "Gửi",
    "media.chat.attachImage": "Gửi ảnh",
    "media.chat.attachFile": "Đính kèm tệp",
    "media.chat.stagedLabel": "Tệp đang chờ gửi",
    "media.chat.removeAttachment": "Gỡ {name}",
    "media.chat.retryAttachment": "Tải lại {name}",
    "media.chat.uploading": "Đang tải lên {name}",
    "media.chat.uploadingShort": "Đang tải lên…",
    "media.chat.uploadFailed": "Không tải lên được",
    "media.chat.uploadType": "Định dạng không được hỗ trợ",
    "media.chat.uploadSize": "Vượt giới hạn dung lượng",
    "media.chat.imageFailed": "Không xử lý được ảnh",
    "media.chat.tooMany": "Mỗi tin nhắn gửi tối đa {count} tệp.",
    "media.chat.typeRejected":
      "Không hỗ trợ định dạng của “{name}”. Hãy gửi ảnh PNG, JPEG, WebP, GIF hoặc tài liệu PDF, Word, Excel, PowerPoint, TXT, CSV, MD, ZIP.",
    "media.chat.sizeRejected":
      "“{name}” vượt giới hạn: ảnh tối đa 5 MB, tệp tối đa 10 MB.",
    "media.chat.sendFailed": "Chưa gửi được tin nhắn. Hãy thử lại.",
    "media.chat.rateLimited": "Bạn gửi hơi nhanh. Hãy thử lại sau giây lát.",
    "media.chat.attachmentExpired":
      "Tệp đính kèm đã hết hạn hoặc đã được gửi. Hãy tải lên lại.",
    "media.chat.attachmentsLabel": "Tệp đính kèm",
    "media.chat.dropTitle": "Thả ảnh hoặc tệp vào đây để gửi",
    "media.chat.viewImage": "Xem ảnh {name}",
    "media.chat.imageLoading": "Đang tải ảnh",
    "media.chat.imageError": "Không tải được ảnh — bấm để thử lại",
    "media.chat.download": "Tải xuống {name}",
    "media.chat.downloadShort": "Tải xuống",
    "media.chat.downloadFailed": "Chưa tải được tệp. Hãy thử lại.",
    "media.chat.downloadOriginal": "Tải ảnh gốc",
    "media.chat.lightboxClose": "Đóng ảnh",
    "media.chat.lightboxDescription":
      "Ảnh đính kèm trong trò chuyện phòng học.",
    "media.chat.expression.open": "Sticker và biểu tượng cảm xúc",
    "media.chat.expression.title": "Chọn sticker hoặc biểu tượng cảm xúc",
    "media.chat.expression.tabs": "Loại biểu cảm",
    "media.chat.expression.tabSticker": "Sticker",
    "media.chat.expression.tabEmoji": "Emoji",
    "media.chat.sticker.search": "Tìm sticker",
    "media.chat.sticker.searchPlaceholder": "Tìm sticker…",
    "media.chat.sticker.clearSearch": "Xóa từ khóa tìm kiếm",
    "media.chat.sticker.hint": "Bấm vào một sticker để gửi ngay.",
    "media.chat.sticker.recent": "Gần đây",
    "media.chat.sticker.results": "{count} sticker",
    "media.chat.sticker.empty": "Không tìm thấy sticker phù hợp.",
    "media.chat.sticker.loading": "Đang tải sticker…",
    "media.chat.sticker.loadFailed": "Chưa tải được bộ sticker.",
    "media.chat.sticker.retry": "Thử lại",
    "media.chat.sticker.readOnly":
      "Cuộc trò chuyện đang chỉ đọc nên chưa gửi được sticker.",
    "media.chat.sticker.sending": "Đang gửi sticker…",
    "media.chat.sticker.packs": "Bộ sticker",
    "media.chat.sticker.creditsLabel":
      "Ghi nguồn bộ {title} theo giấy phép {license} (mở trong thẻ mới)",
    "media.chat.emoji.open": "Biểu tượng cảm xúc",
    "media.chat.emoji.title": "Chọn biểu tượng cảm xúc",
    "media.chat.emoji.search": "Tìm biểu tượng cảm xúc",
    "media.chat.emoji.searchPlaceholder": "Tìm biểu tượng cảm xúc…",
    "media.chat.emoji.clearSearch": "Xóa từ khóa tìm kiếm",
    "media.chat.emoji.categories": "Danh mục biểu tượng",
    "media.chat.emoji.results": "{count} kết quả",
    "media.chat.emoji.empty": "Không tìm thấy biểu tượng phù hợp.",
    "media.chat.emoji.loading": "Đang tải biểu tượng…",
    "media.chat.emoji.loadFailed": "Chưa tải được bộ biểu tượng.",
    "media.chat.emoji.retry": "Thử lại",
    "media.chat.emoji.recentHint": "Emoji bạn dùng sẽ xuất hiện tại đây",
    "media.chat.emoji.category.recent": "Gần đây",
    "media.chat.emoji.category.smileys": "Cảm xúc",
    "media.chat.emoji.category.people": "Con người & Cử chỉ",
    "media.chat.emoji.category.nature": "Động vật & Thiên nhiên",
    "media.chat.emoji.category.food": "Ẩm thực & Đồ uống",
    "media.chat.emoji.category.activities": "Hoạt động & Thể thao",
    "media.chat.emoji.category.travel": "Du lịch & Địa điểm",
    "media.chat.emoji.category.objects": "Đồ vật & Học tập",
    "media.chat.emoji.category.symbols": "Biểu tượng & Toán học",
    "media.chat.emoji.category.flags": "Cờ",
    "home.kicker": "Không gian học tập",
    "home.title": "Tổng quan hôm nay",
    "home.description":
      "Theo dõi lịch học, trao đổi và tài liệu quan trọng trong workspace hiện tại.",
    "home.search.title": "Tìm trong workspace",
    "home.search.description":
      "Tìm metadata phiên học, cuộc trò chuyện và tệp đã sẵn sàng mà bạn được phép xem.",
    "home.search.label": "Từ khóa tìm kiếm",
    "home.search.placeholder": "Tìm phiên học, cuộc trò chuyện hoặc tệp...",
    "home.search.loading": "Đang tìm...",
    "home.search.error": "Chưa thể tìm kiếm trong workspace này.",
    "home.search.empty": "Không có kết quả phù hợp với “{query}”.",
    "home.search.results": "Kết quả tìm kiếm được phép",
    "home.search.kindConversation": "Tin nhắn",
    "home.search.kindFile": "Tệp",
    "home.search.kindSession": "Phiên học",
    "home.search.directConversation": "Trò chuyện trực tiếp",
    "home.search.classConversation": "Trò chuyện lớp học",
    "home.dashboard.title": "Việc cần chú ý",
    "home.dashboard.description":
      "Mỗi khu vực tải độc lập để một dịch vụ gặp lỗi không làm hỏng toàn bộ trang.",
    "home.viewCalendar": "Xem lịch",
    "home.openMessages": "Mở tin nhắn",
    "home.upcoming.title": "Phiên học sắp tới",
    "home.upcoming.empty": "Không có phiên học nào trong 90 ngày tới.",
    "home.unread.title": "Chưa đọc",
    "home.unread.messages": "Tin nhắn",
    "home.unread.notifications": "Thông báo",
    "home.unread.count": "{count} mục chưa đọc",
    "home.recentFiles.title": "Tệp gần đây",
    "home.recentFiles.empty":
      "Chưa có tệp sẵn sàng trong lớp bạn được phép xem.",
    "home.quickLinks": "Lối tắt workspace",
    "home.loading": "Đang tải",
    "home.retryShort": "Thử lại",
    "home.retryArea": "Thử lại {area}",
    "home.cardError":
      "Khu vực này tạm thời chưa tải được. Các khu vực khác vẫn hoạt động.",
    "home.workspace": "Phiên làm việc",
    "home.workspaceValue": "Bản xem trước nội bộ",
    "home.role": "Vai trò hiển thị",
    "home.roleValue": "Giáo viên",
    "home.language": "Ngôn ngữ giao diện",
    "home.language.vi": "Tiếng Việt",
    "home.serviceTitle": "Trạng thái Core API",
    "home.serviceDescription":
      "Kiểm tra endpoint health qua TanStack Query; dữ liệu được cache ngắn hạn và có retry giới hạn.",
    "home.serviceLoading": "Đang kiểm tra Core API...",
    "home.serviceReady": "TutorHub API đã sẵn sàng · {environment}",
    "home.serviceError": "Không thể kết nối Core API.",
    "home.retry": "Kiểm tra lại",
    "home.nextTitle": "Khu vực đang được chuẩn bị",
    "home.nextDescription":
      "Các route dưới đây là khung làm việc, chưa thay thế chức năng nghiệp vụ của từng module.",
    "home.openModule": "Mở {module}",
    "page.comingSoon": "Khu vực này đang được chuẩn bị",
    "page.moduleDescription":
      "P1-02 chỉ thiết lập route, trạng thái giao diện và điểm gắn vertical slice. Logic nghiệp vụ sẽ được bổ sung trong task riêng.",
    "page.backToHome": "Quay về tổng quan",
    "state.forbiddenTitle": "Bạn chưa có quyền truy cập khu vực này",
    "state.forbiddenDescription":
      "Route guard đang minh họa hợp đồng giao diện. Việc kiểm soát quyền thực tế vẫn phải do backend xác nhận.",
    "state.notFoundTitle": "Không tìm thấy trang bạn yêu cầu",
    "state.notFoundDescription":
      "Đường dẫn có thể đã thay đổi hoặc chưa được triển khai.",
    "state.errorTitle": "Hệ thống chưa thể xử lý yêu cầu",
    "state.errorDescription":
      "Hãy thử lại. Nếu sự cố tiếp diễn, nhóm vận hành cần kiểm tra nhật ký phía máy chủ.",
    "state.offlineTitle": "Bạn đang ngoại tuyến",
    "state.offlineDescription":
      "Kết nối mạng chưa sẵn sàng. Dữ liệu cần máy chủ sẽ không được tải cho đến khi kết nối được khôi phục.",
    "state.goHome": "Về tổng quan",
    "state.retry": "Thử lại",
    "stepUp.methodTotp": "Ứng dụng xác thực",
    "stepUp.totpIntro":
      "Mở ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, Apple Passwords…) và nhập mã 6 chữ số đang hiển thị cho TutorHub.",
    "stepUp.totpLabel": "Mã từ ứng dụng xác thực",
    "stepUp.totpHint":
      "Gồm 6 chữ số. Không dùng mã khôi phục ở đây — mã khôi phục chỉ dùng khi đăng nhập.",
    "stepUp.totpRequired": "Hãy nhập mã 6 chữ số từ ứng dụng xác thực.",
    "stepUp.totpFormat": "Mã từ ứng dụng xác thực gồm đúng 6 chữ số.",
    "stepUp.totpInvalid":
      "Mã không đúng hoặc đã được dùng. Hãy chờ mã tiếp theo trong ứng dụng rồi thử lại.",
    "stepUp.aal2Description":
      "Thao tác này cần xác minh hai lớp: hãy xác nhận bằng passkey hoặc mã từ ứng dụng xác thực. Sau khi xác nhận, TutorHub sẽ tiếp tục thao tác đang dở.",
    "stepUp.aal2NoMethod":
      "Tài khoản chưa có passkey hoặc ứng dụng xác thực dùng được để xác minh hai lớp trên trình duyệt này.",
    "stepUp.aal2PasskeyUnsupported":
      "Tài khoản chỉ có passkey để xác minh hai lớp nhưng trình duyệt này không hỗ trợ passkey. Hãy dùng trình duyệt khác hoặc thiết lập thêm ứng dụng xác thực.",
    "stepUp.aal2SettingsHint":
      "Hãy mở Cài đặt để thiết lập ứng dụng xác thực hoặc thêm passkey, sau đó thực hiện lại thao tác.",
    "stepUp.aal2SetupHere":
      "Hãy thiết lập ứng dụng xác thực hoặc thêm passkey ngay trên trang Cài đặt này, sau đó thực hiện lại thao tác.",
    "stepUp.aal2OpenSettings": "Mở Cài đặt bảo mật",
    "stepUp.close": "Đóng",
    "security.mfaOn": "Đã bật",
    "security.mfaRecoveryRemaining": "{count}/10 mã khôi phục",
    "passkeys.assuranceRequired":
      "Tài khoản đã có yếu tố xác minh thứ hai nên thay đổi passkey cần xác minh hai lớp (passkey hoặc ứng dụng xác thực).",
    "profile.passwordAssuranceRequired":
      "Tài khoản đã có yếu tố xác minh thứ hai nên đặt mật khẩu cần xác minh hai lớp (passkey hoặc ứng dụng xác thực).",
    "profile.identityAssuranceRequired":
      "Tài khoản đã có yếu tố xác minh thứ hai nên liên kết danh tính cần xác minh hai lớp (passkey hoặc ứng dụng xác thực).",
    "mfa.cardTitle": "Ứng dụng xác thực",
    "mfa.cardDescription":
      "Xác minh hai bước bằng mã 6 chữ số từ Google Authenticator, Microsoft Authenticator, Apple Passwords hoặc ứng dụng tương tự.",
    "mfa.loading": "Đang tải trạng thái xác minh hai bước",
    "mfa.loadErrorTitle": "Chưa thể tải trạng thái xác minh hai bước",
    "mfa.loadError": "Không thể tải trạng thái xác minh hai bước. Hãy thử lại.",
    "mfa.statusOn": "Đang bật",
    "mfa.statusOff": "Chưa bật",
    "mfa.offDescription":
      "Khi bật, mỗi lần đăng nhập TutorHub sẽ hỏi thêm mã từ ứng dụng xác thực (hoặc một mã khôi phục).",
    "mfa.setup": "Thiết lập ứng dụng xác thực",
    "mfa.settingUp": "Đang chuẩn bị...",
    "mfa.enrollTitle": "Thêm TutorHub vào ứng dụng xác thực",
    "mfa.enrollStepScan":
      "Mở ứng dụng xác thực, chọn thêm tài khoản rồi quét mã QR này.",
    "mfa.enrollStepManual":
      "Không quét được? Nhập khóa thiết lập dưới đây vào ứng dụng (loại khóa: theo thời gian).",
    "mfa.enrollStepConfirm":
      "Nhập mã 6 chữ số ứng dụng đang hiển thị để xác nhận và bật.",
    "mfa.qrLabel": "Mã QR để thêm TutorHub vào ứng dụng xác thực",
    "mfa.qrUnavailable":
      "Không thể tạo mã QR cho thiết lập này. Hãy nhập khóa thiết lập thủ công.",
    "mfa.issuerLabel": "Nhà cung cấp",
    "mfa.accountLabel": "Tài khoản",
    "mfa.secretLabel": "Khóa thiết lập",
    "mfa.copySecret": "Sao chép khóa thiết lập",
    "mfa.secretCopied": "Đã sao chép khóa thiết lập.",
    "mfa.copyFailed":
      "Không thể sao chép tự động. Hãy chọn và sao chép thủ công.",
    "mfa.confirmForm": "Xác nhận ứng dụng xác thực",
    "mfa.codeLabel": "Mã 6 chữ số từ ứng dụng",
    "mfa.codeHint": "Mã đổi sau mỗi 30 giây.",
    "mfa.codeRequired": "Hãy nhập mã gồm 6 chữ số.",
    "mfa.codeFormat": "Mã gồm đúng 6 chữ số.",
    "mfa.codeInvalid":
      "Mã không đúng hoặc đã được dùng. Hãy chờ mã tiếp theo trong ứng dụng rồi thử lại.",
    "mfa.confirm": "Xác nhận và bật",
    "mfa.confirming": "Đang xác nhận...",
    "mfa.cancel": "Hủy",
    "mfa.enabledDone":
      "Đã bật xác minh hai bước. Hãy lưu các mã khôi phục ở nơi an toàn.",
    "mfa.remaining": "Còn {count}/10 mã khôi phục.",
    "mfa.remainingLow":
      "Sắp hết mã khôi phục. Hãy tạo bộ mã mới và cất giữ an toàn.",
    "mfa.remainingNone":
      "Bạn đã dùng hết mã khôi phục. Hãy tạo bộ mã mới ngay để không mất quyền truy cập khi không có ứng dụng xác thực.",
    "mfa.regenerate": "Tạo bộ mã khôi phục mới",
    "mfa.regenerating": "Đang tạo mã...",
    "mfa.regenerateTitle": "Tạo bộ mã khôi phục mới?",
    "mfa.regenerateDescription":
      "Toàn bộ mã khôi phục hiện tại sẽ ngừng hoạt động ngay lập tức. Bạn sẽ nhận 10 mã mới, chỉ hiển thị một lần.",
    "mfa.regenerateConfirm": "Tạo mã mới",
    "mfa.regenerateDone":
      "Đã tạo bộ mã khôi phục mới; các mã cũ không còn dùng được.",
    "mfa.disable": "Tắt ứng dụng xác thực",
    "mfa.disabling": "Đang tắt...",
    "mfa.disableTitle": "Tắt ứng dụng xác thực?",
    "mfa.disableDescription":
      "TutorHub sẽ không hỏi mã từ ứng dụng khi đăng nhập nữa và toàn bộ mã khôi phục hiện tại cũng bị hủy. Tài khoản sẽ kém an toàn hơn.",
    "mfa.disableConfirm": "Tắt xác minh hai bước",
    "mfa.disabledDone": "Đã tắt ứng dụng xác thực và hủy các mã khôi phục.",
    "mfa.conflict":
      "Trạng thái xác minh hai bước vừa thay đổi (có thể ở tab khác). TutorHub đã tải lại thông tin mới nhất.",
    "mfa.reauthRequired":
      "Cần xác nhận danh tính trong 10 phút gần nhất trước khi thay đổi xác minh hai bước.",
    "mfa.assuranceRequired":
      "Tài khoản đã có yếu tố xác minh thứ hai nên thay đổi này cần xác minh hai lớp (passkey hoặc ứng dụng xác thực).",
    "mfa.rateLimited":
      "Bạn đã thử quá nhiều lần. Hãy thử lại sau {seconds} giây.",
    "mfa.rateLimitedNoWait":
      "Bạn đã thử quá nhiều lần. Hãy chờ một lát rồi thử lại.",
    "mfa.busy":
      "Tính năng tạm thời không khả dụng. Hãy thử lại sau {seconds} giây.",
    "mfa.busyNoWait": "Tính năng tạm thời không khả dụng. Hãy thử lại sau.",
    "mfa.network":
      "Không kết nối được tới TutorHub. Hãy kiểm tra mạng rồi thử lại.",
    "mfa.actionError": "Chưa thể hoàn tất thao tác. Hãy thử lại.",
    "mfa.codesTitle": "Lưu mã khôi phục của bạn",
    "mfa.codesDescription":
      "Mỗi mã chỉ dùng được một lần để đăng nhập khi bạn không có ứng dụng xác thực. Các mã này sẽ không hiển thị lại.",
    "mfa.codesWarning":
      "Ai có các mã này đều có thể vượt qua bước xác minh hai bước của bạn. Đừng chia sẻ chúng.",
    "mfa.codesListLabel": "Mã khôi phục",
    "mfa.codesCopy": "Sao chép tất cả",
    "mfa.codesCopied": "Đã sao chép 10 mã khôi phục.",
    "mfa.codesDownload": "Tải xuống tệp .txt",
    "mfa.codesFileHeading": "Mã khôi phục TutorHub",
    "mfa.codesFileWarning":
      "Mỗi mã chỉ dùng được một lần. Hãy cất giữ tệp này ở nơi an toàn.",
    "mfa.codesAcknowledge": "Tôi đã lưu các mã khôi phục ở nơi an toàn",
    "mfa.codesDone": "Hoàn tất",
    "shell.noWorkspaceTitle": "Chưa chọn workspace",
    "shell.noWorkspace":
      "Bạn đang ở Cài đặt tài khoản khi chưa chọn workspace. Hãy chọn hoặc tạo workspace để dùng các tính năng còn lại.",
    "shell.chooseWorkspace": "Chọn hoặc tạo workspace",
    "workspace.openSettings": "Cài đặt tài khoản",
    "workspace.adminMfaRequiredTitle":
      "Workspace quản trị cần xác minh hai lớp",
    "workspace.adminMfaRequired":
      "Để mở workspace với quyền quản trị, hãy xác minh hai lớp bằng passkey hoặc ứng dụng xác thực. Nếu chưa có, hãy thiết lập trong Cài đặt tài khoản.",
    "workspace.adminMfaVerify": "Xác minh ngay",
    "workspace.adminMfaSetup": "Thiết lập xác minh hai lớp",
    "accountLink.verifyNow": "Xác minh hai lớp",
    "schoolSSO.title": "SSO trường học",
    "schoolSSO.description":
      "Cho phép học sinh và giáo viên đăng nhập bằng tài khoản Google Workspace hoặc Microsoft Entra ID của trường sau khi bạn xác minh tên miền email qua DNS.",
    "schoolSSO.loading": "Đang tải cấu hình SSO trường học",
    "schoolSSO.errorTitle": "Không thể tải cấu hình SSO trường học",
    "schoolSSO.errorDescription":
      "Không thể tải kết nối và tên miền. Hãy kiểm tra kết nối mạng và thử lại.",
    "schoolSSO.forbiddenTitle": "Không thể quản lý SSO trường học",
    "schoolSSO.forbiddenDescription":
      "Chỉ quản trị viên của workspace này mới quản lý được SSO trường học.",
    "schoolSSO.assuranceTitle": "Cần xác minh hai bước",
    "schoolSSO.assuranceDescription":
      "Hãy xác minh bằng passkey hoặc ứng dụng xác thực để quản lý SSO trường học.",
    "schoolSSO.verifyNow": "Xác minh ngay",
    "schoolSSO.emptyTitle": "Chưa có kết nối SSO",
    "schoolSSO.emptyDescription":
      "Tạo kết nối Google Workspace hoặc Microsoft Entra ID, sau đó khai báo và xác minh tên miền email của trường.",
    "schoolSSO.createTitle": "Tạo kết nối mới",
    "schoolSSO.kindLabel": "Nhà cung cấp danh tính của trường",
    "schoolSSO.kindGoogle": "Google Workspace",
    "schoolSSO.kindEntra": "Microsoft Entra ID",
    "schoolSSO.orgIDsGoogleLabel": "Tên miền tổ chức Google Workspace (hd)",
    "schoolSSO.orgIDsEntraLabel": "Tenant ID của Microsoft Entra (tid)",
    "schoolSSO.orgIDsGoogleHint":
      "Mỗi dòng một tên miền (hoặc cách nhau bởi dấu phẩy), ví dụ truong.edu.vn.",
    "schoolSSO.orgIDsEntraHint":
      "Mỗi dòng một UUID (hoặc cách nhau bởi dấu phẩy), lấy từ trang Tổng quan của Microsoft Entra.",
    "schoolSSO.orgIDsRequired": "Nhập ít nhất một giá trị.",
    "schoolSSO.orgIDsInvalidGoogle":
      "Mỗi giá trị phải là một tên miền hợp lệ, ví dụ truong.edu.vn.",
    "schoolSSO.orgIDsInvalidEntra":
      "Mỗi giá trị phải là một Tenant ID dạng UUID hợp lệ.",
    "schoolSSO.orgIDsTooMany": "Tối đa 64 giá trị và không được trùng lặp.",
    "schoolSSO.createAction": "Tạo kết nối",
    "schoolSSO.createSuccess":
      "Đã tạo kết nối. Kết nối đang tắt cho đến khi bạn bật.",
    "schoolSSO.connectionsLabel": "Danh sách kết nối SSO",
    "schoolSSO.statusEnabled": "Đang bật",
    "schoolSSO.statusDisabled": "Đang tắt",
    "schoolSSO.enforcedBadge": "Bắt buộc SSO",
    "schoolSSO.enable": "Bật kết nối",
    "schoolSSO.disable": "Tắt kết nối",
    "schoolSSO.enabledSuccess": "Đã bật kết nối.",
    "schoolSSO.disabledSuccess": "Đã tắt kết nối. Bắt buộc SSO cũng được tắt.",
    "schoolSSO.saveOrgIDs": "Lưu danh sách tổ chức",
    "schoolSSO.orgIDsSaved": "Đã lưu danh sách tổ chức.",
    "schoolSSO.joinPolicyLabel": "Khi người mới đăng nhập qua SSO",
    "schoolSSO.joinInvitation": "Cần lời mời",
    "schoolSSO.joinStudent": "Tự động thêm làm Học sinh",
    "schoolSSO.joinPolicyHint":
      "Chỉ áp dụng cho tài khoản được trường xác thực trên tên miền đã xác minh.",
    "schoolSSO.saveJoinPolicy": "Lưu chính sách",
    "schoolSSO.joinPolicySaved": "Đã lưu chính sách tham gia.",
    "schoolSSO.enforceLabel":
      "Bắt buộc đăng nhập qua SSO trường học cho các tên miền đã xác minh",
    "schoolSSO.enforceHint":
      "Email thuộc tên miền đã xác minh sẽ không thể đăng nhập bằng mật khẩu, mã email hoặc đăng ký mới.",
    "schoolSSO.enforceUnavailable":
      "Bật kết nối và xác minh ít nhất một tên miền trước khi bắt buộc SSO.",
    "schoolSSO.enforceConfirmTitle": "Bắt buộc SSO trường học?",
    "schoolSSO.enforceConfirmDescription":
      "Mọi người dùng có email thuộc {domains} sẽ chỉ đăng nhập được qua tài khoản {provider} của trường. Mật khẩu, mã email và đăng ký mới bằng các email này sẽ bị chặn.",
    "schoolSSO.enforceConfirmAdminNote":
      "Nếu email của bạn thuộc các tên miền này, hãy chắc chắn bạn vừa đăng nhập bằng tài khoản trường học trong 10 phút gần nhất để không tự khóa mình.",
    "schoolSSO.enforceConfirm": "Bắt buộc SSO",
    "schoolSSO.enforceOn": "Đã bật bắt buộc SSO trường học.",
    "schoolSSO.enforceOff": "Đã tắt bắt buộc SSO trường học.",
    "schoolSSO.cancel": "Hủy",
    "schoolSSO.dialogCloseLabel": "Đóng hộp thoại",
    "schoolSSO.domainsTitle": "Tên miền email",
    "schoolSSO.domainsEmpty": "Chưa khai báo tên miền nào cho kết nối này.",
    "schoolSSO.domainLabel": "Tên miền email của trường",
    "schoolSSO.domainHint":
      "Ví dụ truong.edu.vn — không nhập @, http:// hay đường dẫn.",
    "schoolSSO.domainInvalid": "Nhập một tên miền hợp lệ, ví dụ truong.edu.vn.",
    "schoolSSO.addDomain": "Khai báo tên miền",
    "schoolSSO.domainPending": "Đang chờ DNS",
    "schoolSSO.domainVerified": "Đã xác minh",
    "schoolSSO.domainDisabled": "Đã vô hiệu hóa",
    "schoolSSO.verifiedAt": "Xác minh lúc {time}",
    "schoolSSO.verifyDNS": "Xác minh DNS",
    "schoolSSO.rotate": "Đổi mã xác minh",
    "schoolSSO.disableDomain": "Vô hiệu hóa",
    "schoolSSO.disableConfirmTitle": "Vô hiệu hóa tên miền {domain}?",
    "schoolSSO.disableConfirmDescription":
      "Tên miền sẽ không còn định tuyến đăng nhập SSO và chính sách bắt buộc SSO không còn áp dụng cho email thuộc tên miền này. Muốn dùng lại, bạn cần khai báo và xác minh lại.",
    "schoolSSO.disableConfirm": "Vô hiệu hóa tên miền",
    "schoolSSO.domainVerifiedSuccess": "Đã xác minh tên miền {domain}.",
    "schoolSSO.domainDisabledSuccess": "Đã vô hiệu hóa tên miền {domain}.",
    "schoolSSO.domainCreatedSuccess":
      "Đã khai báo tên miền {domain}. Hãy thêm bản ghi DNS TXT bên dưới.",
    "schoolSSO.domainRotatedSuccess":
      "Đã tạo mã xác minh mới cho {domain}. Mã cũ không còn dùng được.",
    "schoolSSO.challengeTitle": "Bản ghi DNS TXT cho {domain}",
    "schoolSSO.challengeDescription":
      "Tạo bản ghi TXT này tại nhà cung cấp DNS của tên miền, đợi DNS cập nhật rồi bấm “Xác minh DNS”.",
    "schoolSSO.challengeOneTime":
      "Giá trị chỉ hiển thị một lần, lúc tạo hoặc đổi mã. Nếu làm mất, hãy dùng “Đổi mã xác minh”.",
    "schoolSSO.txtNameLabel": "Tên bản ghi (Host)",
    "schoolSSO.txtValueLabel": "Giá trị TXT",
    "schoolSSO.copyName": "Sao chép tên bản ghi",
    "schoolSSO.copyValue": "Sao chép giá trị TXT",
    "schoolSSO.copied": "Đã sao chép.",
    "schoolSSO.copyManual":
      "Không thể sao chép tự động. Hãy chọn nội dung và sao chép thủ công.",
    "schoolSSO.challengeDone": "Tôi đã lưu bản ghi",
    "schoolSSO.errorLockout":
      "Để không tự khóa tài khoản, bạn cần đăng nhập bằng tài khoản trường học khớp với kết nối này trong 10 phút gần nhất trước khi bật bắt buộc SSO hoặc đổi danh sách tổ chức cho tên miền email của chính bạn. Hãy đăng xuất, chọn “Đăng nhập bằng SSO trường học” rồi thử lại.",
    "schoolSSO.errorDNSMismatch":
      "Chưa tìm thấy bản ghi TXT khớp. Kiểm tra bản ghi {record} có đúng giá trị mới nhất, đợi DNS cập nhật (có thể mất vài phút) rồi thử lại.",
    "schoolSSO.errorConflict":
      "Thao tác xung đột với trạng thái hiện tại: tên miền có thể đã được xác minh ở workspace khác, nhà cung cấp chưa được bật trên hệ thống, kết nối đang tắt hoặc chưa có tên miền nào được xác minh. Hãy kiểm tra rồi thử lại.",
    "schoolSSO.errorInvalid":
      "Giá trị không hợp lệ. Kiểm tra tên miền, danh sách tổ chức và chính sách rồi thử lại.",
    "schoolSSO.errorForbidden":
      "Bạn không còn quyền quản trị SSO trường học cho workspace này.",
    "schoolSSO.errorNotFound":
      "Không tìm thấy kết nối hoặc tên miền. Có thể nó vừa thay đổi; hãy tải lại.",
    "schoolSSO.errorRateLimited":
      "Bạn thao tác quá nhanh. Thử lại sau {seconds} giây.",
    "schoolSSO.errorRateLimitedGeneric":
      "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
    "schoolSSO.errorUnavailable":
      "Dịch vụ SSO trường học hoặc tra cứu DNS tạm thời không khả dụng. Vui lòng thử lại sau.",
    "schoolSSO.errorStepUp":
      "Cần xác nhận lại danh tính để tiếp tục. Hãy thử lại.",
    "schoolSSO.errorNetwork":
      "Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.",
    "schoolSSO.errorGeneric": "Không thể hoàn tất thao tác. Vui lòng thử lại.",
    // ROOM-TOOLS-CODE-01: Classroom tools popover, Code tool, chat code cards.
    "classroomTools.trigger": "Công cụ lớp học",
    "classroomTools.triggerActive": "Đang mở trên sân khấu: {tool}",
    "classroomTools.popoverTitle": "Công cụ lớp học",
    "classroomTools.escapeHint": "Esc để đóng",
    "classroomTools.groupPresent": "Trình bày & cộng tác",
    "classroomTools.groupStem": "STEM",
    "classroomTools.groupActivity": "Hoạt động",
    "classroomTools.groupSession": "Phiên học",
    "classroomTools.openOnStage": "Đang mở trên sân khấu.",
    "classroomTools.whiteboardLabel": "Bảng trắng",
    "classroomTools.whiteboardDescription": "Vẽ và giảng bài trên bảng chung.",
    "classroomTools.codeLabel": "Code",
    "classroomTools.codeTitle": "Công cụ Code",
    "classroomTools.codeDescription":
      "Viết, chạy và chia sẻ mã trong sandbox an toàn.",
    "classroomTools.code.loading": "Đang tải trình soạn code…",
    "classroomTools.code.loadErrorTitle": "Không tải được công cụ Code",
    "classroomTools.code.loadErrorDescription": "Kiểm tra kết nối rồi thử lại.",
    "classroomTools.code.forbiddenTitle": "Bạn không có quyền mở công cụ này",
    "classroomTools.code.forbiddenDescription":
      "Hãy vào lại lớp từ trang chuẩn bị.",
    "classroomTools.code.featureOff":
      "Công cụ Code hiện đang tắt cho môi trường này.",
    "classroomTools.code.language": "Ngôn ngữ",
    "classroomTools.code.run": "Chạy",
    "classroomTools.code.stop": "Dừng",
    "classroomTools.code.runShortcut": "Chạy (Ctrl+Enter)",
    "classroomTools.code.stopShortcut": "Dừng (Ctrl+.)",
    "classroomTools.code.more": "Thao tác khác với mã",
    "classroomTools.code.sendToChat": "Gửi vào Trò chuyện",
    "classroomTools.code.snippets": "Kho Snippet",
    "classroomTools.code.download": "Tải tệp xuống",
    "classroomTools.code.restoreStarter": "Khôi phục mẫu mặc định",
    "classroomTools.code.files": "Tệp trong phiên",
    "classroomTools.code.addFile": "Thêm tệp",
    "classroomTools.code.addFileOf": "Tệp {language}",
    "classroomTools.code.renameFile": "Đổi tên {name}",
    "classroomTools.code.renameLabel": "Tên tệp mới",
    "classroomTools.code.renameHint":
      "Enter để lưu, Esc để hủy. Chỉ dùng chữ, số, dấu . _ -",
    "classroomTools.code.closeFile": "Đóng tệp {name}",
    "classroomTools.code.closeConfirmTitle": "Đóng tệp {name}?",
    "classroomTools.code.closeConfirmDescription":
      "Nội dung tệp sẽ bị xóa khỏi phiên. Hãy tải xuống trước nếu cần giữ lại.",
    "classroomTools.code.cancel": "Hủy",
    "classroomTools.code.closeConfirm": "Đóng tệp",
    "classroomTools.code.fileNameInvalid":
      "Tên tệp chỉ gồm chữ, số, dấu chấm, gạch dưới, gạch ngang (tối đa 64 ký tự).",
    "classroomTools.code.fileNameDuplicate": "Đã có tệp trùng tên.",
    "classroomTools.code.fileLimit": "Đã đạt tối đa {max} tệp trong phiên.",
    "classroomTools.code.sizeLimit":
      "Tổng dung lượng các tệp không được vượt {max}.",
    "classroomTools.code.usage": "{files}/{maxFiles} tệp · {bytes}/64 KB",
    "classroomTools.code.editorLabel": "Trình soạn mã, tệp {name}, {language}",
    "classroomTools.code.editorHelp":
      "Tab: thụt lề · Esc rồi Tab hoặc Ctrl+M: rời trình soạn · Ctrl+Enter: chạy",
    "classroomTools.code.tabFocusOn": "Tab di chuyển focus: Bật",
    "classroomTools.code.tabFocusOff": "Tab di chuyển focus: Tắt",
    "classroomTools.code.emptyTitle": "Chưa có tệp nào",
    "classroomTools.code.emptyDescription":
      "Tạo tệp mới hoặc chọn một mẫu trong Kho Snippet.",
    "classroomTools.code.createPython": "Tạo tệp Python",
    "classroomTools.code.draftRestored": "Đã khôi phục bản nháp của bạn.",
    "classroomTools.code.draftSaved": "Đã lưu nháp trên thiết bị (8 giờ)",
    "classroomTools.code.draftFailed": "Chưa lưu được nháp trên thiết bị",
    "classroomTools.code.outputTabs": "Vùng kết quả",
    "classroomTools.code.tabOutput": "Kết quả",
    "classroomTools.code.tabStdin": "Đầu vào (Stdin)",
    "classroomTools.code.tabPreview": "Xem trước",
    "classroomTools.code.outputRegion": "Kết quả chạy",
    "classroomTools.code.outputEmpty": "Nhấn ▶ Chạy để xem kết quả tại đây.",
    "classroomTools.code.copyOutput": "Sao chép kết quả",
    "classroomTools.code.clearOutput": "Xóa kết quả",
    "classroomTools.code.outputCopied": "Đã sao chép kết quả.",
    "classroomTools.code.copyFailed": "Không sao chép được.",
    "classroomTools.code.statusPreparing": "Đang chuẩn bị {language}…",
    "classroomTools.code.statusDownloading":
      "Đang tải {language} (≈ {size} MB, chỉ lần đầu)…",
    "classroomTools.code.statusInitializing": "Đang khởi động {language}…",
    "classroomTools.code.statusRunning": "Đang chạy…",
    "classroomTools.code.statusOk": "Thành công",
    "classroomTools.code.statusError": "Lỗi",
    "classroomTools.code.statusTimeout": "Quá thời gian 5s",
    "classroomTools.code.statusTruncated": "Đã cắt ở 64 KB",
    "classroomTools.code.statusStopped": "Đã dừng",
    "classroomTools.code.statusCrashed": "Sandbox gặp sự cố",
    "classroomTools.code.summaryOk":
      "Chạy xong sau {duration}, {lines} dòng kết quả.",
    "classroomTools.code.summaryError": "Chương trình báo lỗi sau {duration}.",
    "classroomTools.code.summaryTimeout":
      "Đã dừng sau 5 giây (có thể do vòng lặp vô hạn). Bạn có thể chạy lại ngay.",
    "classroomTools.code.summaryTruncated":
      "Kết quả đã bị cắt ở 64 KB (tối đa 5.000 dòng).",
    "classroomTools.code.summaryStopped": "Đã dừng chương trình.",
    "classroomTools.code.summaryCrashed": "Sandbox gặp sự cố. Hãy chạy lại.",
    "classroomTools.code.runtimeLoadError":
      "Không tải được môi trường chạy. Kiểm tra kết nối rồi thử lại.",
    "classroomTools.code.serverNotice":
      "Trình soạn thảo và chia sẻ mã {language} đã sẵn sàng. Biên dịch trên máy chủ cô lập sẽ mở ở giai đoạn tiếp theo; bạn vẫn có thể tải tệp xuống hoặc gửi vào Trò chuyện.",
    "classroomTools.code.sqlChanges":
      "Đã chạy xong. Số dòng thay đổi: {count}.",
    "classroomTools.code.sqlTable": "Kết quả truy vấn {index}",
    "classroomTools.code.sqlTruncated":
      "Chỉ hiển thị tối đa 500 dòng × 50 cột.",
    "classroomTools.code.stdinLabel":
      "Dữ liệu cho input() / sys.stdin (Python) và input() (JS)",
    "classroomTools.code.stdinHint": "{used}/16 KB · Mỗi dòng là một lần đọc.",
    "classroomTools.code.previewTitle": "Xem trước trang web",
    "classroomTools.code.previewRefresh": "Làm mới",
    "classroomTools.code.previewStop": "Dừng xem trước",
    "classroomTools.code.previewIdle":
      "Nhấn ▶ Chạy với tệp HTML để xem trước trang web.",
    "classroomTools.code.previewStopped": "Đã dừng xem trước.",
    "classroomTools.code.previewNavigated":
      "Trang xem trước tự chuyển sang địa chỉ khác nên đã được dừng.",
    "classroomTools.code.previewStarted": "Đang hiển thị xem trước trang web.",
    "classroomTools.code.previewMissing": "Chưa có tệp HTML để xem trước.",
    "classroomTools.code.resizeOutput": "Đổi kích thước vùng kết quả",
    "classroomTools.code.collapseOutput": "Thu gọn vùng kết quả",
    "classroomTools.code.expandOutput": "Mở rộng vùng kết quả",
    "classroomTools.code.compactViews": "Chế độ xem",
    "classroomTools.code.viewEditor": "Mã",
    "classroomTools.code.sentToChat":
      "Đã điền mã vào ô soạn tin. Hãy kiểm tra rồi bấm Gửi.",
    "classroomTools.code.sentToChatTruncated":
      "Mã dài hơn 4.000 ký tự nên đã được cắt bớt. Hãy kiểm tra trước khi gửi.",
    "classroomTools.code.chatLocked":
      "Trò chuyện đang tạm khóa hoặc chưa sẵn sàng nên chưa gửi được mã.",
    "classroomTools.code.restored":
      "Đã khôi phục mẫu mặc định cho {name}. Nhấn Ctrl+Z để hoàn tác.",
    "classroomTools.code.downloaded": "Đã tải xuống {name}.",
    "classroomTools.code.openedFromChat":
      "Đã mở đoạn mã từ Trò chuyện trong tệp {name}. Mã chưa được chạy.",
    "classroomTools.code.fileAdded": "Đã thêm tệp {name}.",
    "classroomTools.code.fileClosed": "Đã đóng tệp {name}.",
    "classroomTools.code.languageChanged": "Đã chuyển {name} sang {language}.",
    "classroomTools.code.newFileForLanguage": "Đã tạo tệp mẫu {name}.",
    "classroomTools.code.sandboxFrame": "Sandbox chạy mã (ẩn)",
    "classroomTools.live.modeGroup": "Chế độ Code",
    "classroomTools.live.modeClass": "Chung lớp",
    "classroomTools.live.modeMine": "Nháp của tôi",
    "classroomTools.live.modeLive": "đang mở",
    "classroomTools.live.loading": "Đang tải buổi code chung…",
    "classroomTools.live.connection.connecting":
      "Đang kết nối buổi code chung…",
    "classroomTools.live.connection.connected": "Đã kết nối buổi code chung.",
    "classroomTools.live.connection.reconnecting": "Đang khôi phục kết nối…",
    "classroomTools.live.connection.failed": "Mất kết nối buổi code chung.",
    "classroomTools.live.connectionError":
      "Không kết nối được buổi code chung. Hãy thử lại.",
    "classroomTools.live.featureOff":
      "Buổi code chung hiện đang tắt cho môi trường này.",
    "classroomTools.live.forbidden":
      "Bạn không có quyền tham gia buổi code chung này.",
    "classroomTools.live.error": "Không tải được buổi code chung.",
    "classroomTools.live.notStartedTitle": "Chưa bắt đầu",
    "classroomTools.live.notStartedDescription":
      "Giáo viên chưa bắt đầu buổi code chung. Bạn vẫn có thể viết và chạy code trong Nháp của tôi.",
    "classroomTools.live.readyTitle": "Sẵn sàng code cùng cả lớp",
    "classroomTools.live.readyDescription":
      "Cả lớp sẽ thấy mã của bạn theo thời gian thực. Các tệp trong Nháp của bạn được dùng làm điểm bắt đầu.",
    "classroomTools.live.resumeDescription":
      "Buổi code chung đang tạm dừng. Tiếp tục để cả lớp xem lại mã.",
    "classroomTools.live.suspendedTitle": "Đang tạm dừng",
    "classroomTools.live.suspendedDescription":
      "Giáo viên đã tạm dừng buổi code chung. Bạn vẫn có thể dùng Nháp của tôi.",
    "classroomTools.live.closedTitle": "Đã kết thúc",
    "classroomTools.live.closedDescription":
      "Buổi code chung đã kết thúc. Bạn vẫn có thể dùng Nháp của tôi.",
    "classroomTools.live.start": "Bắt đầu buổi code chung",
    "classroomTools.live.starting": "Đang bắt đầu…",
    "classroomTools.live.resume": "Tiếp tục buổi code",
    "classroomTools.live.suspend": "Tạm dừng buổi code",
    "classroomTools.live.close": "Kết thúc buổi code",
    "classroomTools.live.openMine": "Mở Nháp của tôi",
    "classroomTools.live.mutationError":
      "Chưa thực hiện được thao tác. Hãy thử lại.",
    "classroomTools.live.autoSwitched":
      "Giáo viên đã bắt đầu buổi code chung — đã chuyển sang Chung lớp.",
    "classroomTools.live.barLabel": "Trạng thái buổi code chung",
    "classroomTools.live.statusView": "Chế độ xem — giáo viên đang giảng mẫu",
    "classroomTools.live.statusEditGrant": "Bạn đang được quyền sửa tạm thời",
    "classroomTools.live.statusEdit": "Bạn có thể cùng sửa mã",
    "classroomTools.live.statusPresent":
      "Bạn đang trình bày — cả lớp thấy mã này",
    "classroomTools.live.remaining": "· còn {time}",
    "classroomTools.live.follow": "Theo dõi GV",
    "classroomTools.live.followOn": "Đang theo dõi giáo viên.",
    "classroomTools.live.followOff": "Đã tắt Theo dõi GV.",
    "classroomTools.live.fork": "Tạo bản nháp từ mẫu",
    "classroomTools.live.forked":
      "Đã tạo bản nháp từ mẫu trong Nháp của tôi. Bạn có thể sửa và chạy thử.",
    "classroomTools.live.forkedPartial":
      "Mẫu lớn hơn 64 KB nên chỉ chép {copied}/{total} tệp (ưu tiên tệp đang mở) vào Nháp của tôi.",
    "classroomTools.live.forkFailed": "Chưa tạo được bản nháp từ mẫu.",
    "classroomTools.live.upgraded": "Bạn đang được quyền sửa tạm thời.",
    "classroomTools.live.downgraded":
      "Quyền sửa tạm thời đã kết thúc — chuyển về chế độ xem.",
    "classroomTools.live.usage": "{files}/{maxFiles} tệp · {bytes} KB/{max}",
    "classroomTools.live.sizeLimit":
      "Đã chạm giới hạn dung lượng (64 KB mỗi tệp, 256 KB cho cả buổi code).",
    "classroomTools.live.fileError": "Chưa thay đổi được tệp. Hãy thử lại.",
    "classroomTools.live.fileLast": "Buổi code chung cần ít nhất một tệp.",
    "classroomTools.live.presenceTitle": "{name} đang mở tệp này",
    "classroomTools.live.closeConfirmDescription":
      "Tệp sẽ bị xóa khỏi buổi code chung của cả lớp.",
    "classroomTools.snippets.title": "Kho Snippet",
    "classroomTools.snippets.close": "Đóng Kho Snippet",
    "classroomTools.snippets.search": "Tìm snippet",
    "classroomTools.snippets.filter": "Lọc theo ngôn ngữ",
    "classroomTools.snippets.all": "Tất cả",
    "classroomTools.snippets.empty": "Không có snippet phù hợp.",
    "classroomTools.snippets.loading": "Đang tải Kho Snippet…",
    "classroomTools.snippets.loadError": "Không tải được Kho Snippet.",
    "classroomTools.snippets.insertNew": "Chèn thành tệp mới",
    "classroomTools.snippets.insertCurrent": "Chèn vào tệp hiện tại",
    "classroomTools.snippets.inserted": "Đã chèn “{title}”.",
    "classroomTools.snippets.count": "{count} snippet",
    "classroomTools.library.sources": "Nguồn snippet",
    "classroomTools.library.sourceBuiltin": "Mẫu có sẵn",
    "classroomTools.library.sourcePersonal": "Của tôi",
    "classroomTools.library.sourceClass": "Của lớp",
    "classroomTools.library.saveOpen": "Lưu vào Kho",
    "classroomTools.library.saveMenu": "Lưu vào Kho Snippet…",
    "classroomTools.library.saveTitle": "Lưu vào Kho Snippet",
    "classroomTools.library.editTitle": "Sửa snippet",
    "classroomTools.library.fieldTitle": "Tiêu đề",
    "classroomTools.library.fieldDescription": "Mô tả ngắn (tùy chọn)",
    "classroomTools.library.fieldScope": "Phạm vi",
    "classroomTools.library.scopePersonal": "Cá nhân",
    "classroomTools.library.scopeClass": "Chia sẻ cho lớp",
    "classroomTools.library.sourceFile":
      "Nội dung: toàn bộ tệp {name} ({size}).",
    "classroomTools.library.sourceSelection":
      "Nội dung: đoạn đang chọn trong {name} ({size}).",
    "classroomTools.library.sourceNone": "Hãy mở một tệp để lưu vào Kho.",
    "classroomTools.library.sourceEmpty":
      "Tệp đang mở trống — chưa có gì để lưu.",
    "classroomTools.library.replaceContent": "Thay nội dung bằng mã đang mở",
    "classroomTools.library.titleRequired": "Hãy nhập tiêu đề (1–120 ký tự).",
    "classroomTools.library.saveSubmit": "Lưu vào Kho",
    "classroomTools.library.saveChanges": "Lưu thay đổi",
    "classroomTools.library.saving": "Đang lưu…",
    "classroomTools.library.saved": "Đã lưu “{title}” vào Kho Snippet.",
    "classroomTools.library.openNew": "Mở thành tệp mới",
    "classroomTools.library.insertCurrent": "Chèn vào tệp đang mở",
    "classroomTools.library.loadingDetail": "Đang tải…",
    "classroomTools.library.detailError":
      "Không tải được nội dung snippet. Hãy thử lại.",
    "classroomTools.library.edit": "Sửa",
    "classroomTools.library.editLabel": "Sửa snippet “{title}”",
    "classroomTools.library.delete": "Xóa",
    "classroomTools.library.deleteLabel": "Xóa snippet “{title}”",
    "classroomTools.library.deleteConfirm":
      "Xóa “{title}”? Không thể hoàn tác.",
    "classroomTools.library.deleted": "Đã xóa “{title}” khỏi Kho Snippet.",
    "classroomTools.library.loadMore": "Tải thêm",
    "classroomTools.library.meta": "{author} · {file} · {size}",
    "classroomTools.library.emptyPersonal":
      "Bạn chưa lưu snippet nào. Bấm “Lưu vào Kho” để lưu mã đang mở.",
    "classroomTools.library.emptyClass": "Lớp chưa có snippet chung.",
    "classroomTools.library.loadError": "Không tải được Kho Snippet.",
    "classroomTools.library.forbidden": "Bạn không có quyền xem kho này.",
    "classroomTools.library.featureOff":
      "Kho Snippet bền vững đang tắt cho workspace này.",
    "classroomTools.library.errorSnippetQuota":
      "Bạn đã đạt giới hạn số snippet. Hãy xóa bớt snippet cũ rồi lưu lại.",
    "classroomTools.library.errorStorageQuota":
      "Workspace đã hết dung lượng lưu mã. Hãy xóa bớt snippet hoặc bản nháp.",
    "classroomTools.library.errorConflict":
      "Snippet vừa được sửa ở nơi khác. Hãy mở lại rồi thử lại.",
    "classroomTools.library.errorForbidden":
      "Bạn không có quyền thực hiện thao tác này với snippet của lớp.",
    "classroomTools.library.errorNotFound": "Snippet không còn tồn tại.",
    "classroomTools.library.errorInvalid":
      "Kiểm tra lại tiêu đề (1–120 ký tự), mô tả (tối đa 280 ký tự) và nội dung.",
    "classroomTools.library.errorTooLarge": "Nội dung vượt quá 64 KB.",
    "classroomTools.library.errorFailed": "Chưa lưu được. Hãy thử lại.",
    "classroomTools.scratchpad.loading": "Đang tải bản nháp…",
    "classroomTools.scratchpad.saving": "Đang lưu…",
    "classroomTools.scratchpad.saved": "Đã lưu trên máy chủ",
    "classroomTools.scratchpad.unsaved": "Có thay đổi chưa lưu",
    "classroomTools.scratchpad.notSaved": "Chưa lưu lên máy chủ",
    "classroomTools.scratchpad.conflictShort": "Có xung đột bản nháp",
    "classroomTools.scratchpad.loadedFromServer":
      "Đã mở bản nháp đã lưu trên máy chủ.",
    "classroomTools.scratchpad.conflict":
      "Bản nháp đã được cập nhật từ tab/thiết bị khác. Tự động lưu đang tạm dừng.",
    "classroomTools.scratchpad.loadServer": "Tải bản trên máy chủ",
    "classroomTools.scratchpad.overwrite": "Ghi đè bằng bản đang gõ",
    "classroomTools.scratchpad.errorTooLarge":
      "Bản nháp vượt 256 KB nên chưa lưu được lên máy chủ. Chữ đang gõ vẫn còn nguyên.",
    "classroomTools.scratchpad.errorQuota":
      "Workspace đã hết dung lượng lưu mã nên chưa lưu được bản nháp. Chữ đang gõ vẫn còn nguyên.",
    "classroomTools.scratchpad.errorUnavailable":
      "Bản nháp trên máy chủ không dùng được trong phòng này. Mã vẫn được giữ trên thiết bị.",
    "classroomTools.scratchpad.errorFailed":
      "Chưa lưu được bản nháp lên máy chủ. Chữ đang gõ vẫn còn nguyên.",
    "classroomTools.scratchpad.share": "Gửi bài cho GV",
    "classroomTools.scratchpad.shared": "Đã gửi GV · Ngừng chia sẻ",
    "classroomTools.scratchpad.sharedOn":
      "Đã gửi bài cho giáo viên. Giáo viên có thể xem (chỉ đọc) cho đến khi bạn ngừng chia sẻ.",
    "classroomTools.scratchpad.sharedOff":
      "Đã ngừng chia sẻ bài làm với giáo viên.",
    "classroomTools.scratchpad.shareConflict":
      "Hãy giải quyết xung đột bản nháp trước khi gửi bài.",
    "classroomTools.scratchpad.shareUnsaved":
      "Chưa lưu được bản nháp nên chưa gửi bài cho giáo viên.",
    "classroomTools.scratchpad.shareFailed":
      "Chưa thay đổi được việc chia sẻ. Hãy thử lại.",
    "classroomTools.shared.button": "Bài học sinh",
    "classroomTools.shared.buttonCount": "Bài học sinh ({count})",
    "classroomTools.shared.title": "Bài học sinh",
    "classroomTools.shared.close": "Đóng Bài học sinh",
    "classroomTools.shared.refresh": "Làm mới",
    "classroomTools.shared.hint":
      "Chỉ hiện bài học sinh chủ động gửi. Xem chỉ đọc — mã không bao giờ tự chạy.",
    "classroomTools.shared.loading": "Đang tải bài học sinh…",
    "classroomTools.shared.empty": "Chưa có học sinh nào gửi bài.",
    "classroomTools.shared.count": "{count} bài đang chia sẻ",
    "classroomTools.shared.loadError": "Không tải được danh sách bài.",
    "classroomTools.shared.forbidden":
      "Chỉ đội ngũ giảng dạy của phòng mới xem được bài học sinh.",
    "classroomTools.shared.itemMeta":
      "{files} tệp · {language} · {size} · {time}",
    "classroomTools.shared.loadingDetail": "Đang tải bài làm…",
    "classroomTools.shared.detailError": "Không tải được bài làm.",
    "classroomTools.shared.revoked": "Học sinh đã ngừng chia sẻ bài làm này.",
    "classroomTools.shared.back": "Danh sách",
    "classroomTools.shared.detailTitle": "Bài của {name}",
    "classroomTools.shared.readOnly": "Chỉ đọc",
    "classroomTools.shared.files": "Tệp của học sinh",
    "classroomTools.shared.fileLabel": "Tệp {name} của {student} (chỉ đọc)",
    "classroomTools.shared.stdin": "Dữ liệu vào (stdin)",
    "classroomTools.shared.openCopy": "Mở bản sao vào Nháp của tôi",
    "classroomTools.shared.comment": "Gửi nhận xét vào Trò chuyện",
    "classroomTools.shared.commentOpened":
      "Đã mở Trò chuyện để nhận xét cho {name}.",
    "classroomTools.shared.copied":
      "Đã mở bản sao bài của {name} trong Nháp của tôi. Mã chưa được chạy.",
    "classroomTools.shared.copiedPartial":
      "Bài của {name} lớn hơn giới hạn nên đã chép {copied}/{total} tệp vào Nháp của tôi. Mã chưa được chạy.",
    "classroomTools.portable.export": "Xuất gói dự án (.json)",
    "classroomTools.portable.import": "Nhập gói dự án (.json)",
    "classroomTools.portable.exported": "Đã xuất {name}.",
    "classroomTools.portable.exportFailed": "Chưa xuất được gói dự án.",
    "classroomTools.portable.imported":
      "Đã nhập {count} tệp vào Nháp của tôi. Mã chưa được chạy.",
    "classroomTools.portable.importedPartial":
      "Dự án lớn hơn giới hạn của Nháp của tôi nên đã nhập {copied}/{total} tệp (tệp đang mở trước). Mã chưa được chạy.",
    "classroomTools.portable.errorChecksum":
      "Gói dự án đã bị sửa đổi (sai mã kiểm tra checksum) nên đã bị từ chối.",
    "classroomTools.portable.errorUnsafe":
      "Gói dự án chứa khóa không an toàn nên đã bị từ chối.",
    "classroomTools.portable.errorFormat":
      "Đây không phải gói dự án TutorHub (tutorhub.code.workspace.v1).",
    "classroomTools.portable.errorTooLarge":
      "Gói dự án vượt giới hạn (tối đa 512 KB, 8 tệp, 64 KB mỗi tệp).",
    "classroomTools.portable.errorCrypto":
      "Trình duyệt này không kiểm tra được gói dự án.",
    "classroomTools.portable.errorRead": "Không đọc được tệp đã chọn.",
    "classroomTools.portable.errorInvalid":
      "Gói dự án không hợp lệ nên đã bị từ chối.",
    "media.chat.codeCardLabel": "Đoạn mã {language}",
    "media.chat.codeCopy": "Sao chép mã",
    "media.chat.codeCopied": "Đã sao chép mã.",
    "media.chat.codeOpen": "Mở trong Code",
    "media.chat.codeOpened":
      "Đã mở đoạn mã trong công cụ Code. Mã chưa được chạy.",
    "media.chat.codeUnknownLanguage": "Mã",
    // ROOM-TOOLS-FILES-01B: classroom Documents tool (ADR-0045 Slice 1).
    "classroomTools.filesLabel": "Tài liệu",
    "classroomTools.filesTitle": "Công cụ Tài liệu",
    "classroomTools.filesDescription":
      "Mở PDF/ảnh của lớp, tìm kiếm và đưa đề sang Bảng trắng.",
    "classroomTools.files.loading": "Đang tải công cụ Tài liệu…",
    "classroomTools.files.loadErrorTitle": "Không tải được công cụ Tài liệu",
    "classroomTools.files.loadErrorDescription":
      "Kiểm tra kết nối rồi thử lại.",
    "classroomTools.files.featureOff": "Công cụ Tài liệu đang tắt",
    "classroomTools.files.featureOffDescription":
      "Quản trị viên tổ chức chưa bật Tài liệu hoặc tải tệp lên cho lớp học.",
    "classroomTools.files.forbiddenTitle": "Không thể mở Tài liệu",
    "classroomTools.files.forbiddenDescription":
      "Bạn cần ở trong phòng học để xem tài liệu của phòng.",
    "classroomTools.files.cancel": "Hủy",
    "classroomTools.files.chat.open": "Mở trong Tài liệu",
    "classroomTools.files.chat.save": "Lưu vào Kho tài liệu",
    "classroomTools.files.chat.share": "Chia sẻ vào Trò chuyện (Trang {page})",
    "classroomTools.files.chat.temporary":
      "Đang xem tệp đính kèm từ Trò chuyện",
    "classroomTools.files.chat.openFailed":
      "Chưa mở được tệp trong Tài liệu. Hãy thử lại.",
    "classroomTools.files.chat.saveFailed":
      "Chưa lưu được tệp vào kho. Hãy thử lại.",
    "classroomTools.files.notes.title": "Ghi chú riêng",
    "classroomTools.files.notes.pagesCount": "{count} trang có ghi chú",
    "classroomTools.files.notes.privacy":
      "Chỉ mình bạn thấy · Tự động lưu 30 ngày",
    "classroomTools.files.notes.loading": "Đang tải ghi chú…",
    "classroomTools.files.notes.saving": "Đang lưu…",
    "classroomTools.files.notes.saved": "Đã lưu",
    "classroomTools.files.notes.conflict":
      "Ghi chú đã thay đổi ở phiên khác. Đã tải bản mới và giữ nội dung bạn vừa gõ. Bấm Thử lại để lưu.",
    "classroomTools.files.notes.limit":
      "Bạn đã đạt giới hạn tài liệu có ghi chú riêng. Hãy xóa hết ghi chú ở một tài liệu khác rồi thử lại.",
    "classroomTools.files.notes.error":
      "Chưa đồng bộ được ghi chú. Hãy thử lại.",
    "classroomTools.files.notes.count": "{count}/2.000 ký tự",
    "classroomTools.files.notes.list": "Các trang có ghi chú",
    "classroomTools.files.notes.empty": "Chưa có ghi chú trong tài liệu này.",
    "classroomTools.files.notes.close": "Đóng ghi chú riêng",
    "classroomTools.files.notes.tooLarge":
      "Nội dung quá dài để lưu. Hãy rút ngắn ghi chú.",
    "classroomTools.files.export.title": "Xuất PDF học bài",
    "classroomTools.files.export.notesError":
      "Chưa tải được ghi chú riêng. Hãy thử lại hoặc tải PDF với nội dung đang có.",
    "classroomTools.files.export.ink": "Kèm nét chữa bài trên lớp",
    "classroomTools.files.export.notes": "Kèm ghi chú riêng của tôi",
    "classroomTools.files.export.appendix": "Ghi chú học tập cá nhân",
    "classroomTools.files.export.loading": "Đang kiểm tra nét vẽ và ghi chú…",
    "classroomTools.files.export.working": "Đang tạo PDF…",
    "classroomTools.files.export.download": "Tải PDF học bài",
    "classroomTools.files.export.error":
      "Chưa tạo được PDF học bài. Vui lòng thử lại.",
    "classroomTools.files.export.inkError":
      "Chưa tải được nét chữa bài. Hãy thử lại hoặc tải PDF không kèm nét.",
    "classroomTools.files.library.title": "Kho tài liệu",
    "classroomTools.files.library.subtitle":
      "Tài liệu của lớp và tệp riêng của phòng học này.",
    "classroomTools.files.library.close": "Đóng kho tài liệu",
    "classroomTools.files.library.loading": "Đang tải kho tài liệu…",
    "classroomTools.files.library.error": "Không tải được kho tài liệu.",
    "classroomTools.files.library.forbidden":
      "Bạn không có quyền xem tài liệu của phòng này.",
    "classroomTools.files.library.emptyTitle": "Chưa có tài liệu nào",
    "classroomTools.files.library.emptyUploader":
      "Tải lên PDF hoặc ảnh đề bài để cả lớp cùng xem.",
    "classroomTools.files.library.emptyViewer":
      "Giáo viên chưa chia sẻ tài liệu nào trong phòng này.",
    "classroomTools.files.library.listLabel": "Danh sách tài liệu",
    "classroomTools.files.library.loadMore": "Tải thêm",
    "classroomTools.files.library.sourceClass": "Tệp của lớp",
    "classroomTools.files.library.sourceRoom": "Tệp phòng học",
    "classroomTools.files.library.sourceClassShort": "Lớp",
    "classroomTools.files.library.sourceRoomShort": "Phòng",
    "classroomTools.files.library.count": "{count} tài liệu",
    "classroomTools.files.library.kindPdf": "PDF",
    "classroomTools.files.library.kindPdfPages": "PDF · {count} trang",
    "classroomTools.files.library.kindImage": "Ảnh",
    "classroomTools.files.library.activeContent": "Có nội dung chủ động",
    "classroomTools.files.library.open": "Mở",
    "classroomTools.files.library.openNamed": "Mở {name}",
    "classroomTools.files.library.download": "Tải bản gốc",
    "classroomTools.files.library.downloadNamed": "Tải bản gốc {name}",
    "classroomTools.files.library.downloadFailed":
      "Không tải được bản gốc. Hãy thử lại.",
    "classroomTools.files.library.downloadForbidden":
      "Bạn không được phép tải bản gốc của tệp này.",
    "classroomTools.files.library.allowStudentDownload":
      "Cho phép HS tải bản gốc",
    "classroomTools.files.library.allowStudentDownloadShort": "Cho phép HS tải",
    "classroomTools.files.library.deleteNamed": "Xóa {name} khỏi phòng",
    "classroomTools.files.library.deleteConfirm": "Xóa tài liệu khỏi phòng?",
    "classroomTools.files.library.deleteConfirmLabel": "Xác nhận xóa {name}",
    "classroomTools.files.library.deleteAction": "Xóa khỏi phòng",
    "classroomTools.files.library.conflict":
      "Tài liệu vừa thay đổi. Danh sách đã được làm mới, hãy thử lại.",
    "classroomTools.files.library.updateFailed":
      "Không lưu được thay đổi. Hãy thử lại.",
    "classroomTools.files.status.pending": "Đang chờ tải lên…",
    "classroomTools.files.status.processing": "Đang kiểm tra tệp…",
    "classroomTools.files.status.rejected": "Tệp bị từ chối:",
    "classroomTools.files.rejected.checksum_mismatch":
      "nội dung không khớp mã kiểm tra, hãy tải lại.",
    "classroomTools.files.rejected.media_type_mismatch":
      "định dạng thật không khớp đuôi tệp.",
    "classroomTools.files.rejected.file_too_large_for_viewer":
      "tệp quá lớn (PDF tối đa 50 MiB, ảnh 10 MiB).",
    "classroomTools.files.rejected.pdf_encrypted":
      "PDF có mật khẩu, hãy gỡ mật khẩu rồi tải lại.",
    "classroomTools.files.rejected.pdf_too_many_pages":
      "PDF vượt 300 trang, hãy tách nhỏ.",
    "classroomTools.files.rejected.pdf_invalid":
      "PDF bị hỏng hoặc không hợp lệ.",
    "classroomTools.files.rejected.image_dimensions_exceeded":
      "ảnh vượt 50 megapixel.",
    "classroomTools.files.rejected.image_invalid":
      "ảnh bị hỏng hoặc không hợp lệ.",
    "classroomTools.files.rejected.unknown": "tệp không hợp lệ.",
    "classroomTools.files.upload.open": "Tải tài liệu lên",
    "classroomTools.files.upload.hint":
      "Kéo-thả PDF (≤ 50 MiB) hoặc ảnh PNG/JPEG/WebP (≤ 10 MiB) vào đây",
    "classroomTools.files.upload.choose": "Chọn tệp",
    "classroomTools.files.upload.scopeLegend": "Lưu tài liệu ở",
    "classroomTools.files.upload.scopeRoom": "Chỉ phòng này (30 ngày)",
    "classroomTools.files.upload.scopeClass": "Lưu vào Kho lớp",
    "classroomTools.files.upload.allowStudentDownload":
      "Cho phép học sinh tải bản gốc",
    "classroomTools.files.upload.problemType":
      "Chỉ nhận PDF, PNG, JPEG hoặc WebP.",
    "classroomTools.files.upload.problemEmpty": "Tệp trống.",
    "classroomTools.files.upload.problemPdfTooLarge": "PDF vượt 50 MiB.",
    "classroomTools.files.upload.problemImageTooLarge": "Ảnh vượt 10 MiB.",
    "classroomTools.files.upload.progressLabel": "Tiến trình tải lên",
    "classroomTools.files.upload.phaseIdle": "",
    "classroomTools.files.upload.phaseChecksum": "Đang tính mã kiểm tra…",
    "classroomTools.files.upload.phaseReserving": "Đang chuẩn bị tải lên…",
    "classroomTools.files.upload.phaseUploading": "Đang tải lên",
    "classroomTools.files.upload.phaseFinalizing": "Đang hoàn tất…",
    "classroomTools.files.upload.phaseComplete":
      "Đã tải lên. Hệ thống đang kiểm tra tệp.",
    "classroomTools.files.upload.failed": "Tải lên thất bại. Hãy thử lại.",
    "classroomTools.files.upload.forbidden":
      "Bạn không có quyền tải tài liệu vào phòng này.",
    "classroomTools.files.upload.rateLimited":
      "Bạn tải lên quá nhanh. Hãy đợi một lát.",
    "classroomTools.files.viewer.preparing": "Đang chuẩn bị tài liệu…",
    "classroomTools.files.viewer.downloading": "Đang tải tài liệu {percent}%",
    "classroomTools.files.viewer.downloadProgress": "Tiến trình tải tài liệu",
    "classroomTools.files.viewer.opening": "Đang mở tài liệu…",
    "classroomTools.files.viewer.forbidden":
      "Không mở được tài liệu này (không có quyền hoặc đã bị xóa).",
    "classroomTools.files.viewer.tooLarge":
      "Tệp lớn hơn 50 MiB nên không xem được trong phòng.",
    "classroomTools.files.viewer.integrity":
      "Tài liệu tải về không khớp mã kiểm tra nên đã bị loại bỏ.",
    "classroomTools.files.viewer.loadError": "Không tải được tài liệu.",
    "classroomTools.files.viewer.parseError": "Không đọc được tài liệu này.",
    "classroomTools.files.viewer.pageError": "Không hiển thị được trang này.",
    "classroomTools.files.viewer.region":
      "Trình xem tài liệu: {name}, trang {page} trên {count}",
    "classroomTools.files.viewer.regionImage": "Trình xem ảnh: {name}",
    "classroomTools.files.viewer.page": "Trang {page}",
    "classroomTools.files.viewer.pageInput": "Trang (1–{count})",
    "classroomTools.files.viewer.libraryKey": "{name} — mở Kho tài liệu",
    "classroomTools.files.viewer.zoomGroup": "Thu phóng",
    "classroomTools.files.viewer.zoomIn": "Phóng to",
    "classroomTools.files.viewer.zoomOut": "Thu nhỏ",
    "classroomTools.files.viewer.zoomValue": "Mức thu phóng {percent}%",
    "classroomTools.files.viewer.fitMode": "Chế độ hiển thị",
    "classroomTools.files.viewer.fitWidth": "Vừa chiều ngang",
    "classroomTools.files.viewer.fitPage": "Vừa trang",
    "classroomTools.files.viewer.fitCustom": "Tùy chỉnh",
    "classroomTools.files.viewer.more": "Thêm tùy chọn",
    "classroomTools.files.viewer.thumbnails": "Trang thu nhỏ",
    "classroomTools.files.viewer.showThumbnails": "Hiện trang thu nhỏ",
    "classroomTools.files.viewer.hideThumbnails": "Ẩn trang thu nhỏ",
    "classroomTools.files.search.open": "Tìm trong tài liệu",
    "classroomTools.files.search.label": "Tìm trong tài liệu",
    "classroomTools.files.search.placeholder": "Tìm chữ trong tài liệu…",
    "classroomTools.files.search.ignoreDiacritics": "Bỏ qua dấu",
    "classroomTools.files.search.previous": "Kết quả trước",
    "classroomTools.files.search.next": "Kết quả sau",
    "classroomTools.files.search.close": "Đóng tìm kiếm",
    "classroomTools.files.search.scanning": "Đang tìm… {scanned}/{count} trang",
    "classroomTools.files.search.none": "Không tìm thấy kết quả.",
    "classroomTools.files.search.results": "{count} kết quả trên {pages} trang",
    "classroomTools.files.search.scanned":
      "Tài liệu dạng ảnh quét: không có chữ để tìm hoặc đọc bằng trình đọc màn hình.",
    "classroomTools.files.links.internal": "Đi tới trang {page}",
    "classroomTools.files.links.external": "Liên kết ngoài: {host}",
    "classroomTools.files.links.mailto": "Gửi thư tới {address}",
    "classroomTools.files.links.confirmTitle": "Mở liên kết ngoài?",
    "classroomTools.files.links.confirmBody":
      "Liên kết trong tài liệu sẽ mở trang web sau ở thẻ mới:",
    "classroomTools.files.links.confirmOpen": "Mở liên kết",
    "classroomTools.files.links.confirmMailTitle": "Mở ứng dụng thư?",
    "classroomTools.files.links.confirmMailBody":
      "Liên kết trong tài liệu sẽ soạn thư tới:",
    "classroomTools.files.links.confirmMail": "Soạn thư",
    "classroomTools.files.activeContent.title": "Tệp có nội dung chủ động",
    "classroomTools.files.activeContent.body":
      "“{name}” khai báo JavaScript, hành động tự chạy, biểu mẫu XFA hoặc tệp đính kèm. Trình xem TutorHub không bao giờ chạy chúng, nhưng phần mềm PDF trên máy bạn có thể chạy.",
    "classroomTools.files.activeContent.advice":
      "Chỉ tải nếu bạn tin nguồn tệp, và mở bằng trình đọc PDF đã tắt JavaScript.",
    "classroomTools.files.activeContent.confirm": "Vẫn tải bản gốc",
    "classroomTools.files.snippet.menu": "Đưa sang Bảng trắng",
    "classroomTools.files.snippet.sendPage": "Đưa nguyên trang hiện tại",
    "classroomTools.files.snippet.crop": "Kéo chọn vùng cắt",
    "classroomTools.files.snippet.cropLabel": "Vùng cắt sang Bảng trắng",
    "classroomTools.files.snippet.cropHint":
      "Kéo để chọn vùng. Mũi tên để di chuyển, Shift + mũi tên để đổi kích thước, Enter để xác nhận, Esc để hủy.",
    "classroomTools.files.snippet.cropConfirm": "Đưa vùng này sang Bảng trắng",
    "classroomTools.files.snippet.working": "Đang chuẩn bị ảnh cho Bảng trắng…",
    "classroomTools.files.snippet.tooLarge":
      "Vùng này vẫn lớn hơn 40 KiB sau 8 lần nén. Hãy chọn vùng nhỏ hơn.",
    "classroomTools.files.snippet.readOnly":
      "Bạn chỉ có quyền xem Bảng trắng nên không thể đưa ảnh sang.",
    "classroomTools.files.snippet.failed":
      "Không tạo được ảnh từ trang này. Hãy thử lại.",
    "classroomTools.files.snippet.dismiss": "Đóng thông báo",
    "classroomTools.files.snippet.includeInk": "Kèm nét chữa trên trang",
    "classroomTools.files.present.present": "Trình chiếu cho lớp",
    "classroomTools.files.present.presentNamed": "Trình chiếu {name} cho lớp",
    "classroomTools.files.present.presentingBadge": "Đang trình chiếu",
    "classroomTools.files.present.presentFailed":
      "Chưa trình chiếu được tài liệu này. Hãy thử lại.",
    "classroomTools.files.present.transitionFailed":
      "Chưa cập nhật được buổi trình chiếu. Hãy thử lại.",
    "classroomTools.files.present.modeGroup": "Chế độ Tài liệu",
    "classroomTools.files.present.modeClass": "Trình chiếu lớp",
    "classroomTools.files.present.modePrivate": "Xem riêng",
    "classroomTools.files.present.modeLive": "đang trình chiếu",
    "classroomTools.files.present.autoSwitched":
      "Giáo viên vừa trình chiếu tài liệu — đã chuyển sang Trình chiếu lớp.",
    "classroomTools.files.present.liveBar": "Trạng thái trình chiếu",
    "classroomTools.files.present.statusPresenter":
      "Bạn đang trình chiếu — cả lớp ở trang {page}",
    "classroomTools.files.present.statusViewer":
      "Đang xem giáo viên trình chiếu",
    "classroomTools.files.present.statusEditor":
      "Bạn đang được phép vẽ tạm thời",
    "classroomTools.files.present.statusLocked": "GV đang khóa theo dõi",
    "classroomTools.files.present.follow": "Theo dõi GV",
    "classroomTools.files.present.followLock": "Khóa theo dõi",
    "classroomTools.files.present.hidePage": "Ẩn trang {page} với HS",
    "classroomTools.files.present.showPage": "Hiện lại trang {page}",
    "classroomTools.files.present.lastPage":
      "Cần giữ ít nhất 1 trang hiển thị cho học sinh.",
    "classroomTools.files.present.hiddenBadge": "Đã ẩn với HS",
    "classroomTools.files.present.pageHiddenLabel":
      "Trang {page} (đã ẩn với học sinh)",
    "classroomTools.files.present.returnToPresenter":
      "Quay về trang GV (Trang {page})",
    "classroomTools.files.present.controls": "Điều khiển trình chiếu",
    "classroomTools.files.present.suspend": "Tạm dừng trình chiếu",
    "classroomTools.files.present.resume": "Tiếp tục trình chiếu",
    "classroomTools.files.present.close": "Kết thúc trình chiếu",
    "classroomTools.files.present.suspendedTitle":
      "Buổi trình chiếu đang tạm dừng",
    "classroomTools.files.present.suspendedBody":
      "Học sinh đang không thấy tài liệu. Tiếp tục để mở lại đúng trang và nét chữa.",
    "classroomTools.files.present.documentGoneTitle":
      "Tài liệu đang trình chiếu không còn trong Kho tài liệu",
    "classroomTools.files.present.documentGoneBody":
      "Tệp gốc đã bị xóa hoặc hết hạn. Hãy kết thúc buổi trình chiếu này.",
    "classroomTools.files.present.documentGoneViewer":
      "Tài liệu đang trình chiếu không còn khả dụng.",
    "classroomTools.files.present.connecting": "Đang kết nối nét chữa…",
    "classroomTools.files.present.retry": "Kết nối lại nét chữa",
    "classroomTools.files.present.upgraded":
      "Giáo viên cho phép bạn vẽ lên tài liệu.",
    "classroomTools.files.present.downgraded":
      "Quyền vẽ tạm thời đã kết thúc — chuyển về chế độ xem.",
    "classroomTools.files.ink.toolbar": "Công cụ chú thích",
    "classroomTools.files.ink.tool.select": "Chọn / cuộn",
    "classroomTools.files.ink.tool.pen": "Bút viết",
    "classroomTools.files.ink.tool.highlighter": "Bút dạ quang",
    "classroomTools.files.ink.tool.eraser": "Tẩy nét",
    "classroomTools.files.ink.tool.laser": "Laser chỉ bài",
    "classroomTools.files.ink.tone.label": "Màu nét",
    "classroomTools.files.ink.tone.menu": "Màu nét: {name}",
    "classroomTools.files.ink.tone.yellow": "Vàng",
    "classroomTools.files.ink.tone.red": "Đỏ",
    "classroomTools.files.ink.tone.blue": "Xanh dương",
    "classroomTools.files.ink.tone.green": "Xanh lá",
    "classroomTools.files.ink.tone.purple": "Tím",
    "classroomTools.files.ink.tone.orange": "Cam",
    "classroomTools.files.ink.tone.black": "Đen",
    "classroomTools.files.ink.tone.pink": "Hồng",
    "classroomTools.files.ink.width.label": "Cỡ nét",
    "classroomTools.files.ink.width.menu": "Cỡ nét: {size}",
    "classroomTools.files.ink.width.s": "Nhỏ (S)",
    "classroomTools.files.ink.width.m": "Vừa (M)",
    "classroomTools.files.ink.width.l": "Lớn (L)",
    "classroomTools.files.ink.undo": "Hoàn tác (Ctrl+Z)",
    "classroomTools.files.ink.redo": "Làm lại (Ctrl+Y)",
    "classroomTools.files.ink.clearPage": "Xóa tất cả nét trang {page}",
    "classroomTools.files.ink.clearTitle": "Xóa tất cả nét trên trang {page}?",
    "classroomTools.files.ink.clearBody":
      "Mọi nét của cả lớp trên trang này sẽ bị xóa với tất cả mọi người.",
    "classroomTools.files.ink.clearConfirm": "Xóa nét",
    "classroomTools.files.ink.laserMark": "Laser của giáo viên",
    "classroomTools.files.ink.laserOf": "Laser của {name}",
    "classroomTools.files.ink.dismiss": "Đóng thông báo",
    "classroomTools.files.ink.error.pageLimit":
      "Trang này đã đủ số nét tối đa. Hãy xóa bớt nét cũ.",
    "classroomTools.files.ink.error.documentLimit":
      "Tài liệu đã đạt giới hạn nét chữa. Hãy xóa bớt nét cũ.",
    "classroomTools.files.ink.error.notOwned":
      "Bạn chỉ xóa được nét của chính mình.",
    "classroomTools.files.ink.error.strokeTooLarge":
      "Nét vẽ quá dài. Hãy vẽ ngắn hơn.",
    "classroomTools.files.ink.error.readOnly":
      "Bạn đang ở chế độ xem nên không vẽ được.",
    "classroomTools.files.ink.error.failed":
      "Chưa lưu được nét vẽ. Hãy thử lại.",
    "whiteboard.snippet.caption": "Trích từ {name} — trang {page}",
    "whiteboard.snippet.captionImage": "Trích từ {name}",
    "whiteboard.snippet.pending":
      "Ảnh trích từ tài liệu đang chờ: sẽ chèn khi Bảng trắng sẵn sàng.",
    "whiteboard.snippet.inserted":
      "Đã chèn ảnh trích từ tài liệu vào Bảng trắng.",
    "whiteboard.snippet.limit":
      "Bảng trắng đã đạt giới hạn 12 ảnh trích từ tài liệu. Hãy xóa bớt hoặc mở bảng mới.",
    "whiteboard.snippet.readOnly":
      "Bạn không có quyền sửa Bảng trắng nên ảnh trích chưa được chèn.",
    "whiteboard.snippet.tooLarge": "Ảnh trích vượt 40 KiB nên không được chèn.",
    "whiteboard.snippet.failed": "Không chèn được ảnh trích. Hãy thử lại.",
    "whiteboard.snippet.dismiss": "Đóng thông báo",
    // LAVIE-01B: Lavie AI workspace in Messages.
    "lavie.entryTitle": "Lavie AI",
    "lavie.entryDescription": "Trợ lý học tập & giảng dạy",
    "lavie.loading": "Đang mở Lavie AI…",
    "lavie.capabilitiesErrorTitle": "Chưa kiểm tra được Lavie AI",
    "lavie.capabilitiesErrorDescription":
      "Không tải được cấu hình của tổ chức. Hãy thử lại.",
    "lavie.forbiddenTitle": "Lavie AI chưa được bật",
    "lavie.forbiddenDescription":
      "Tổ chức của bạn chưa bật trợ lý Lavie AI. Hãy liên hệ quản trị viên nếu cần dùng.",
    "lavie.chatLabel": "Trò chuyện với Lavie AI",
    "lavie.messagesLabel": "Nội dung cuộc trò chuyện",
    "lavie.you": "Bạn",
    "lavie.assistantName": "Lavie",
    "lavie.newChat": "Cuộc trò chuyện mới",
    "lavie.untitled": "Cuộc trò chuyện mới",
    "lavie.historyTitle": "Lịch sử trò chuyện",
    "lavie.historyDescription": "Các cuộc trò chuyện của bạn với Lavie.",
    "lavie.historyCollapse": "Thu gọn lịch sử",
    "lavie.historyExpand": "Mở lịch sử",
    "lavie.studioName": "Lavie",
    "lavie.backToMessages": "Về Tin nhắn",
    "lavie.classSpacesHeading": "Không gian lớp học",
    "lavie.classSpacesMore": "Xem thêm lớp",
    "lavie.classSpacesLess": "Thu gọn danh sách lớp",
    "lavie.classSpaceHint": "Trò chuyện mới trong lớp {class}",
    "lavie.historyOpenDrawer": "Mở lịch sử trò chuyện",
    "lavie.historyClose": "Đóng lịch sử",
    "lavie.historyLoading": "Đang tải lịch sử…",
    "lavie.historyEmpty": "Chưa có cuộc trò chuyện nào.",
    "lavie.historyError": "Không tải được lịch sử.",
    "lavie.loadMore": "Xem thêm",
    "lavie.loadingMore": "Đang tải thêm",
    "lavie.searchButton": "Tìm kiếm",
    "lavie.searchTitle": "Tìm kiếm trong Lavie",
    "lavie.searchDescription":
      "Tìm cuộc trò chuyện, lớp học và thao tác. Dùng phím mũi tên để chọn, Enter để mở.",
    "lavie.searchLabel": "Tìm cuộc trò chuyện, lớp học, thao tác",
    "lavie.searchPlaceholder": "Tìm cuộc trò chuyện, lớp học…",
    "lavie.searchClear": "Xóa tìm kiếm",
    "lavie.searchClearShort": "Xóa",
    "lavie.searchClose": "Đóng tìm kiếm",
    "lavie.searchFilters": "Loại kết quả",
    "lavie.searchTabAll": "Tất cả",
    "lavie.searchTabChats": "Cuộc trò chuyện",
    "lavie.searchTabClasses": "Lớp học",
    "lavie.searchSectionChats": "Cuộc trò chuyện",
    "lavie.searchSectionClasses": "Lớp học",
    "lavie.searchSectionActions": "Thao tác",
    "lavie.searchSeeAllChats": "Xem tất cả cuộc trò chuyện",
    "lavie.searchSeeAllResults": "Xem tất cả kết quả",
    "lavie.searchCurrent": "Đang mở",
    "lavie.searchSearching": "Đang tìm…",
    "lavie.searchResults": "{count} kết quả",
    "lavie.searchNoMatch": "Không tìm thấy kết quả cho “{query}”",
    "lavie.searchNoMatchHint":
      "Thử từ khóa ngắn hơn hoặc tìm theo tên lớp học.",
    "lavie.searchChatsError": "Không tải được cuộc trò chuyện.",
    "lavie.searchChatsForbidden":
      "Bạn không có quyền xem lịch sử Lavie trong không gian này.",
    "lavie.searchHintMove": "Chọn",
    "lavie.searchHintOpen": "Mở",
    "lavie.searchHintClose": "Đóng",
    "lavie.groupPinned": "Đã ghim",
    "lavie.groupRecent": "Gần đây",
    "lavie.threadActions": "Tùy chọn cho {title}",
    "lavie.pin": "Ghim",
    "lavie.unpin": "Bỏ ghim",
    "lavie.rename": "Đổi tên",
    "lavie.renameLabel": "Tên cuộc trò chuyện",
    "lavie.renameHint": "Enter để lưu, Esc để hủy, tối đa 60 ký tự.",
    "lavie.delete": "Xóa cuộc trò chuyện",
    "lavie.deleteTitle": "Xóa cuộc trò chuyện?",
    "lavie.deleteDescription":
      "“{title}” sẽ biến mất khỏi lịch sử của bạn và bị xóa hẳn sau 30 ngày.",
    "lavie.deleteConfirm": "Xóa",
    "lavie.cancel": "Hủy",
    "lavie.pinned": "Đã ghim “{title}”",
    "lavie.unpinned": "Đã bỏ ghim “{title}”",
    "lavie.renamed": "Đã đổi tên thành “{title}”",
    "lavie.deleted": "Đã xóa cuộc trò chuyện",
    "lavie.actionFailed": "Chưa lưu được thay đổi. Hãy thử lại.",
    "lavie.greetingMorning": "Chào buổi sáng, {name}",
    "lavie.greetingAfternoon": "Chào buổi chiều, {name}",
    "lavie.greetingEvening": "Chào buổi tối, {name}",
    "lavie.greetingMorningAnonymous": "Chào buổi sáng",
    "lavie.greetingAfternoonAnonymous": "Chào buổi chiều",
    "lavie.greetingEveningAnonymous": "Chào buổi tối",
    "lavie.suggestionsLabel": "Gợi ý để bắt đầu",
    "lavie.chipStudentExplain": "Giải thích khái niệm",
    "lavie.chipStudentExplainPrompt":
      "Giải thích giúp mình khái niệm … theo từng bước, kèm một ví dụ dễ hiểu.",
    "lavie.chipStudentHint": "Gợi ý hướng làm bài",
    "lavie.chipStudentHintPrompt":
      "Mình đang làm bài Toán/Lý/Hóa này: … Hãy gợi ý hướng làm từng bước, đừng giải hết giúp mình.",
    "lavie.chipStudentCheck": "Kiểm tra lỗi sai trong bài",
    "lavie.chipStudentCheckPrompt":
      "Kiểm tra giúp mình bài làm sau và chỉ ra chỗ chưa đúng: …",
    "lavie.chipStudentPlan": "Lập kế hoạch ôn tập",
    "lavie.chipStudentPlanPrompt":
      "Lập giúp mình kế hoạch ôn tập 7 ngày cho môn … trước bài kiểm tra.",
    "lavie.chipTeacherOutline": "Soạn dàn ý bài giảng",
    "lavie.chipTeacherOutlinePrompt":
      "Soạn dàn ý bài giảng 45 phút về chủ đề … cho học sinh lớp …, có mục tiêu, hoạt động và câu hỏi kiểm tra.",
    "lavie.chipTeacherQuiz": "Tạo câu hỏi phân hóa",
    "lavie.chipTeacherQuizPrompt":
      "Tạo 9 câu hỏi về … chia ba mức nhận biết, thông hiểu, vận dụng, kèm đáp án.",
    "lavie.chipTeacherExample": "Ví dụ thực tế trên lớp",
    "lavie.chipTeacherExamplePrompt":
      "Gợi ý 3 ví dụ thực tế gần gũi để minh họa … trên lớp.",
    "lavie.chipTeacherFeedback": "Nhận xét mang tính xây dựng",
    "lavie.chipTeacherFeedbackPrompt":
      "Viết mẫu nhận xét mang tính xây dựng cho học sinh có bài làm như sau: …",
    "lavie.disclaimer":
      "Lavie là AI và có thể nhầm lẫn. Hãy kiểm tra lại các thông tin quan trọng.",
    "lavie.composerLabel": "Nhắn cho Lavie",
    "lavie.composerPlaceholder": "Hỏi Lavie bất cứ điều gì…",
    "lavie.composerHint": "Enter để gửi, Shift + Enter để xuống dòng.",
    "lavie.send": "Gửi",
    "lavie.stop": "Dừng",
    "lavie.characterCount": "{count}/{limit} ký tự",
    "lavie.tooLong":
      "Câu hỏi dài hơn {limit} ký tự. Hãy rút gọn trước khi gửi.",
    "lavie.modeLabel": "Chế độ: {mode}",
    "lavie.modeMenuTitle": "Chọn chế độ",
    "lavie.modeTutor": "Gia sư",
    "lavie.modeTutorDescription": "Gợi mở từng bước để bạn tự giải.",
    "lavie.modeSolve": "Giải chi tiết",
    "lavie.modeSolveDescription": "Lời giải đầy đủ, rõ từng bước.",
    "lavie.modeSolveLocked": "Tổ chức đã tắt lời giải đầy đủ cho học sinh.",
    "lavie.modeDeep": "Suy luận sâu",
    "lavie.modeDeepDescription": "Suy nghĩ kỹ hơn cho bài khó.",
    "lavie.modeDeepRemaining": "Còn {count}/{limit} lượt hôm nay",
    "lavie.modeDeepExhausted":
      "Đã hết lượt hôm nay. Hãy dùng Gia sư hoặc Giải chi tiết.",
    "lavie.offline":
      "Bạn đang ngoại tuyến. Nháp vẫn được giữ; hãy gửi khi có mạng lại.",
    "lavie.busyElsewhere":
      "Lavie đang trả lời ở một cuộc trò chuyện khác. Hãy chờ xong rồi gửi.",
    "lavie.statusAnswering": "Lavie đang trả lời…",
    "lavie.statusDone": "Lavie đã trả lời xong",
    "lavie.statusStopped": "Đã dừng phản hồi",
    "lavie.statusError": "Lavie gặp lỗi khi trả lời",
    "lavie.thinking": "Đang suy luận…",
    "lavie.thinkingFor": "Đang suy luận… {seconds} giây",
    "lavie.thought": "Đã suy luận",
    "lavie.thoughtFor": "Đã suy luận {seconds} giây",
    "lavie.interrupted": "Đã dừng phản hồi",
    "lavie.blocked": "Lavie dừng câu trả lời này để giữ an toàn cho bạn.",
    "lavie.retry": "Thử lại",
    "lavie.runErrorTitle": "Lavie chưa trả lời được.",
    "lavie.runErrorRetryable": "Hãy thử lại sau giây lát.",
    "lavie.quotaTitle": "Bạn đã dùng hết lượt hỏi Lavie hiện tại.",
    "lavie.quotaCountdown": "Có thể gửi lại sau {time}.",
    "lavie.quotaReady": "Bạn có thể gửi lại ngay bây giờ.",
    "lavie.budgetExhausted":
      "Lavie đang tạm dừng vì hệ thống đã dùng hết ngân sách AI tháng này. Nội dung bạn gõ vẫn được giữ.",
    "lavie.unavailable":
      "Lavie đang tạm bảo trì. Hãy thử lại sau ít phút; nội dung bạn gõ vẫn được giữ.",
    "lavie.featureDisabled": "Tổ chức vừa tắt Lavie AI.",
    "lavie.conflict":
      "Lavie vẫn đang trả lời ở cuộc trò chuyện này. Hãy chờ xong rồi gửi tiếp.",
    "lavie.validationError":
      "Không gửi được câu hỏi này. Hãy kiểm tra lại nội dung.",
    "lavie.sendFailed": "Chưa gửi được. Kiểm tra kết nối rồi thử lại.",
    "lavie.dismiss": "Đóng thông báo",
    "lavie.threadLoading": "Đang tải cuộc trò chuyện…",
    "lavie.threadErrorTitle": "Không tải được cuộc trò chuyện",
    "lavie.threadErrorDescription": "Kiểm tra kết nối rồi thử lại.",
    "lavie.threadMissingTitle": "Không tìm thấy cuộc trò chuyện",
    "lavie.threadMissingDescription": "Cuộc trò chuyện có thể đã bị xóa.",
    "lavie.startNew": "Bắt đầu cuộc trò chuyện mới",
    "lavie.jumpToLatest": "Xuống nội dung mới nhất",
    "lavie.copy": "Sao chép",
    "lavie.copied": "Đã sao chép",
    "lavie.copyFailed": "Không sao chép được",
    "lavie.edit": "Sửa",
    "lavie.editLabel": "Sửa câu hỏi",
    "lavie.editSend": "Gửi",
    "lavie.regenerate": "Thử lại",
    "lavie.branchLabel": "Phiên bản {index} trên {total}",
    "lavie.branchPrevious": "Phiên bản trước",
    "lavie.branchNext": "Phiên bản sau",
    "lavie.feedbackGood": "Câu trả lời hữu ích",
    "lavie.feedbackBad": "Câu trả lời chưa tốt",
    "lavie.feedbackReasonsLabel": "Điều gì chưa ổn?",
    "lavie.feedbackInaccurate": "Chưa chính xác",
    "lavie.feedbackTooShort": "Quá tắt",
    "lavie.feedbackOffTarget": "Chưa đúng ý",
    "lavie.feedbackOther": "Khác",
    "lavie.feedbackThanks": "Cảm ơn bạn đã góp ý",
    "lavie.feedbackFailed": "Chưa gửi được đánh giá",
    "lavie.imageLink": "Ảnh: {alt}",
    "lavie.imageLinkUntitled": "Ảnh bên ngoài",
    "lavie.tableLabel": "Bảng",
    "lavie.taskDone": "Đã xong",
    "lavie.taskOpen": "Chưa xong",
    "lavie.attach": "Đính kèm tệp",
    "lavie.attachHint": "Ảnh, PDF, Word, Excel, văn bản hoặc mã nguồn",
    "lavie.attachDisabled":
      "Tổ chức đã tắt tải tệp lên. Bạn vẫn nhắn chữ và hỏi về tin nhắn được.",
    "lavie.attachments": "Tệp đính kèm",
    "lavie.dropTitle": "Thả ảnh đề bài hoặc tài liệu vào đây",
    "lavie.dropHint": "Ảnh, PDF, Word, Excel, văn bản, mã nguồn",
    "lavie.fileRemove": "Gỡ {name}",
    "lavie.fileRetry": "Thử lại {name}",
    "lavie.fileQueued": "Đang chờ…",
    "lavie.fileReading": "Đang đọc tệp…",
    "lavie.filePages": "Đang đọc trang {page}/{pages}…",
    "lavie.fileUploading": "Đang tải lên…",
    "lavie.fileReady": "Sẵn sàng",
    "lavie.fileReadyNamed": "{name} đã sẵn sàng",
    "lavie.fileFailedNamed": "{name}: {reason}",
    "lavie.filePageCount": "{count} trang",
    "lavie.fileScanned": "{count} trang scan đọc bằng ảnh",
    "lavie.fileScanSkipped":
      "Chỉ {count} trang scan đầu được đọc bằng hình ảnh.",
    "lavie.fileLastKept":
      "Câu hỏi đã sửa cần giữ ít nhất một tệp. Muốn bỏ hết tệp, hãy gửi câu hỏi mới.",
    "lavie.filesBusy": "Đang xử lý tệp. Bạn gửi được ngay khi xong.",
    "lavie.fileKind.image": "Ảnh",
    "lavie.fileKind.pdf": "PDF",
    "lavie.fileKind.pdf_page_image": "Trang PDF",
    "lavie.fileKind.document": "Word",
    "lavie.fileKind.spreadsheet": "Excel",
    "lavie.fileKind.code": "Mã",
    "lavie.fileKind.text": "Văn bản",
    "lavie.fileError.exif_metadata_present":
      "Ảnh còn dữ liệu EXIF/vị trí nên bị từ chối.",
    "lavie.fileError.pdf_active_content":
      "PDF chứa mã tự chạy hoặc bị khóa nên không đọc được.",
    "lavie.fileError.page_limit_exceeded":
      "Tệp PDF vượt quá giới hạn 50 trang.",
    "lavie.fileError.page_count_mismatch":
      "Không xác định được số trang PDF. Hãy lưu lại tệp rồi thử.",
    "lavie.fileError.checksum_mismatch":
      "Tệp bị thay đổi khi tải lên. Hãy thử lại.",
    "lavie.fileError.unsupported_media_type":
      "Định dạng không được hỗ trợ hoặc tệp bị hỏng.",
    "lavie.fileError.invalid_extracted_text":
      "Không đọc được chữ trong tệp này.",
    "lavie.fileError.image_dimensions_exceeded": "Ảnh quá lớn để xử lý.",
    "lavie.fileError.size_limit_exceeded":
      "Tệp vượt giới hạn dung lượng (PDF 25 MB, tệp khác 10 MB).",
    "lavie.fileError.quota_exceeded":
      "Đã chạm giới hạn tải tệp. Hãy thử lại sau ít phút.",
    "lavie.fileError.storage_unavailable":
      "Kho lưu tệp đang tạm gián đoạn. Hãy thử lại sau.",
    "lavie.fileError.uploads_disabled": "Tổ chức đã tắt tải tệp lên.",
    "lavie.fileError.version_conflict":
      "Tệp đã hết hạn hoặc thay đổi. Hãy gỡ và đính kèm lại.",
    "lavie.fileError.network":
      "Tải lên thất bại. Kiểm tra kết nối rồi thử lại.",
    "lavie.fileError.empty_file": "Tệp rỗng.",
    "lavie.fileError.not_utf8": "Tệp không phải văn bản UTF-8 hợp lệ.",
    "lavie.fileError.pdf_encrypted": "PDF có mật khẩu nên không đọc được.",
    "lavie.fileError.archive_invalid": "Tệp Word/Excel bị hỏng.",
    "lavie.fileError.archive_too_large": "Tệp Word/Excel quá lớn khi giải nén.",
    "lavie.fileError.limit_images": "Mỗi câu hỏi tối đa 4 ảnh.",
    "lavie.fileError.limit_documents":
      "Mỗi câu hỏi tối đa 5 tệp tài liệu hoặc mã nguồn.",
    "lavie.fileError.limit_total_images":
      "Mỗi câu hỏi tối đa 8 ảnh, kể cả trang PDF scan.",
    "lavie.fileError.limit_total": "Mỗi câu hỏi tối đa 12 tệp.",
    "lavie.quoteLabel": "Trích dẫn từ cuộc trò chuyện",
    "lavie.quoteCode": "Khối mã",
    "lavie.quoteRemove": "Bỏ trích dẫn",
    "lavie.quoteKeep": "Giữ trích dẫn",
    "lavie.quoteUnavailable":
      "Tin nhắn được trích dẫn đã bị thu hồi hoặc không còn khả dụng.",
    "lavie.sourcesMissing":
      "Có tệp đính kèm đã hết hạn hoặc không còn. Hãy gỡ rồi đính kèm lại.",
    "lavie.attachmentOpen": "Xem ảnh {name}",
    "lavie.attachmentLoading": "Đang tải ảnh…",
    "lavie.attachmentFailed": "Không tải được ảnh",
    "lavie.attachmentReload": "Tải lại ảnh {name}",
    "lavie.attachmentDownload": "Tải xuống {name}",
    "lavie.attachmentDownloadFailed": "Không tải được tệp. Hãy thử lại.",
    "lavie.attachmentExpired": "Đã hết hạn lưu",
    "lavie.lightboxTitle": "Ảnh đính kèm",
    "lavie.lightboxClose": "Đóng ảnh",
    "lavie.lightboxZoomIn": "Xem kích thước thật",
    "lavie.lightboxZoomOut": "Thu vừa khung",
    "lavie.editAttachments": "Tệp của câu hỏi",
    "lavie.artifactsTitle": "Artifacts",
    "lavie.artifactCreating": "Đang tạo: {title}…",
    "lavie.artifactVersion": "v{version}",
    "lavie.artifactVersionLatest": "v{version} (mới nhất)",
    "lavie.artifactIncomplete": "Chưa hoàn tất — chỉ xem mã nguồn",
    "lavie.artifactInterrupted": "Bị dừng khi đang tạo",
    "lavie.artifactTypeMermaid": "Sơ đồ Mermaid",
    "lavie.artifactTypeMarkdown": "Tài liệu",
    "lavie.artifactTypeCode": "Mã {language}",
    "lavie.artifactTypeCodePlain": "Mã nguồn",
    "lavie.artifactTypeQuiz": "Bài trắc nghiệm",
    "lavie.artifactClose": "Đóng Artifacts",
    "lavie.artifactDrawerDescription":
      "Bản xem trước, mã nguồn và các phiên bản của artifact. Nhấn Esc để đóng.",
    "lavie.artifactLoading": "Đang tải artifact…",
    "lavie.artifactErrorTitle": "Không tải được artifact",
    "lavie.artifactErrorDescription": "Kiểm tra kết nối rồi thử lại.",
    "lavie.artifactForbiddenTitle": "Bạn không có quyền xem artifact này",
    "lavie.artifactForbiddenDescription":
      "Artifact chỉ hiển thị trong cuộc trò chuyện Lavie của chính bạn.",
    "lavie.artifactMissingTitle": "Không tìm thấy artifact",
    "lavie.artifactMissingDescription":
      "Phiên bản này đã bị xóa hoặc không còn thuộc cuộc trò chuyện.",
    "lavie.artifactSwitchLabel": "Artifact",
    "lavie.artifactVersionLabel": "Phiên bản",
    "lavie.artifactOldVersion": "Bạn đang xem phiên bản cũ (v{version}).",
    "lavie.artifactBackToLatest": "Về bản mới nhất",
    "lavie.artifactToolbar": "Công cụ artifact",
    "lavie.artifactViewsLabel": "Chế độ xem",
    "lavie.artifactTabPreview": "Xem trước",
    "lavie.artifactTabSource": "Mã nguồn",
    "lavie.artifactViewport": "Khung xem",
    "lavie.artifactViewportDesktop": "Máy tính",
    "lavie.artifactViewportTablet": "Máy tính bảng (768px)",
    "lavie.artifactViewportMobile": "Điện thoại (375px)",
    "lavie.artifactReload": "Tải lại",
    "lavie.artifactStop": "Dừng preview",
    "lavie.artifactRestart": "Chạy lại",
    "lavie.artifactStopped": "Đã dừng bản xem trước.",
    "lavie.artifactFullscreen": "Toàn màn hình",
    "lavie.artifactFullscreenClose": "Thoát toàn màn hình",
    "lavie.artifactFullscreenDescription": "Nhấn Esc để thoát toàn màn hình.",
    "lavie.artifactInFullscreen":
      "Bản xem trước đang mở ở chế độ toàn màn hình.",
    "lavie.artifactCopySource": "Sao chép mã nguồn",
    "lavie.artifactExport": "Xuất tệp",
    "lavie.artifactExportAs": "Tải {format}",
    "lavie.artifactExportNeedsPreview": "Mở bản xem trước để xuất",
    "lavie.artifactExported": "Đã tải {name}.",
    "lavie.artifactExportFailed": "Không xuất được tệp. Vui lòng thử lại.",
    "lavie.artifactPrinting": "Đang mở hộp thoại in để lưu PDF…",
    "lavie.artifactInvalidNotice":
      "Artifact chưa hoàn tất nên không được chạy; bạn chỉ xem được mã nguồn.",
    "lavie.artifactStreaming": "Lavie đang viết artifact này…",
    "lavie.artifactFrameTitle": "Bản xem trước cách ly của {title}",
    "lavie.artifactRendering": "Đang hiển thị…",
    "lavie.artifactRenderError": "Không hiển thị được: {message}",
    "lavie.artifactEscaped":
      "Bản xem trước đã dừng vì artifact cố rời khỏi vùng cách ly.",
    "lavie.artifactRuntimeError": "Lỗi khi chạy (dòng {line}): {message}",
    "lavie.artifactRuntimeErrorNoLine": "Lỗi khi chạy: {message}",
    "lavie.artifactRunnerLabel": "Chạy thử mã",
    "lavie.artifactRunnerFrame": "Môi trường chạy mã cách ly",
    "lavie.artifactRun": "Chạy thử",
    "lavie.artifactRunStop": "Dừng",
    "lavie.artifactRunIdle":
      "Bấm Chạy thử để chạy mã trong môi trường cách ly.",
    "lavie.artifactRunPreparingFirst":
      "Đang tải môi trường chạy (lần đầu khoảng {size} MB)…",
    "lavie.artifactRunPreparing": "Đang tải môi trường chạy… {percent}%",
    "lavie.artifactRunRunning": "Đang chạy…",
    "lavie.artifactRunOk": "Chạy xong trong {duration}.",
    "lavie.artifactRunError": "Chương trình báo lỗi.",
    "lavie.artifactRunTimeout": "Đã dừng: chạy quá {seconds} giây.",
    "lavie.artifactRunStopped": "Đã dừng.",
    "lavie.artifactRunCrashed": "Môi trường chạy gặp sự cố. Hãy thử lại.",
    "lavie.artifactRunRuntimeError":
      "Không tải được môi trường chạy. Kiểm tra kết nối rồi thử lại.",
    "lavie.artifactRunNoOutput": "(Không có đầu ra)",
    "lavie.artifactRunTruncated":
      "Kết quả quá dài nên đã được cắt bớt (tối đa 64 KB / 1.000 dòng).",
    "lavie.artifactStdin": "Dữ liệu vào (stdin)",
    "lavie.artifactOutput": "Kết quả chạy",
    "lavie.artifactSqlTable": "Kết quả truy vấn {index}",
    "lavie.artifactSqlChanges": "{count} dòng đã thay đổi.",
    "lavie.quizCheck": "Kiểm tra đáp án",
    "lavie.quizReset": "Làm lại",
    "lavie.quizScore": "Đúng {correct}/{total}",
    "lavie.quizCorrect": "Đúng",
    "lavie.quizWrong": "Chưa đúng.",
    "lavie.quizAnswer": "Đáp án: {answer}",
    "lavie.quizAnswerKey": "Đáp án",
    "lavie.quizYourAnswer": "Câu trả lời của bạn",
    "lavie.quizMultipleHint": "Chọn tất cả đáp án đúng.",
    "lavie.quizInvalid":
      "Bài trắc nghiệm không đúng định dạng nên không hiển thị được.",
    "lavie.citeDocument": "Tài liệu lớp",
    "lavie.citePage": "· tr. {page}",
    "lavie.citePending": "{name}, trang {page} (đang kiểm chứng)",
    "lavie.citeOpen": "Mở {name} ở trang {page}",
    "lavie.threadClass": "Lớp: {class}",
    "lavie.classFree": "Trò chuyện tự do",
    "lavie.classFreeDescription": "Không gắn với lớp nào",
    "lavie.classPickerTitle": "Hỏi trong lớp nào?",
    "lavie.classPickerLabel": "Lớp của cuộc trò chuyện: {class}",
    "lavie.classRoleStaff": "Giáo viên",
    "lavie.classRoleStudent": "Học sinh",
    "lavie.classLockLocked": "Đang khóa giờ kiểm tra",
    "lavie.classLockHints": "Chỉ gợi ý (giờ kiểm tra)",
    "lavie.classesLoading": "Đang tải danh sách lớp…",
    "lavie.classesError": "Không tải được danh sách lớp.",
    "lavie.classesEmpty": "Bạn chưa có lớp đang hoạt động.",
    "lavie.classMissing":
      "Không mở được lớp này với Lavie (lớp đã đóng hoặc bạn không còn trong lớp). Cuộc trò chuyện sẽ là trò chuyện tự do.",
    "lavie.classDocsShort": "Tài liệu lớp",
    "lavie.classDocsButton": "Chọn tài liệu PDF của lớp",
    "lavie.classDocsButtonCount": "Tài liệu PDF của lớp: đã chọn {count}",
    "lavie.classDocsHint":
      "Lavie trả lời dựa trên tài liệu PDF của lớp và trích dẫn đúng trang",
    "lavie.classDocsTitle": "Tài liệu PDF của lớp {class}",
    "lavie.classDocsDescription":
      "Chọn tối đa {limit} tệp PDF để Lavie trả lời theo nội dung và trích dẫn đúng trang.",
    "lavie.classDocsListLabel": "Tài liệu PDF của lớp",
    "lavie.classDocsLoading": "Đang tải tài liệu của lớp…",
    "lavie.classDocsEmptyTitle": "Lớp chưa có tài liệu PDF",
    "lavie.classDocsEmptyDescription":
      "Giáo viên có thể tải tài liệu PDF lên trong mục Tài liệu của lớp.",
    "lavie.classDocsErrorTitle": "Không tải được tài liệu của lớp",
    "lavie.classDocsErrorDescription": "Kiểm tra kết nối rồi thử lại.",
    "lavie.classDocsForbiddenTitle": "Bạn không xem được tài liệu của lớp này",
    "lavie.classDocsForbiddenDescription":
      "Có thể bạn không còn trong lớp hoặc lớp đã đóng.",
    "lavie.classDocsCount": "Đã chọn {count}/{limit}",
    "lavie.classDocsDone": "Xong",
    "lavie.classDocsClose": "Đóng danh sách tài liệu",
    "lavie.classDocsFull": "đã đủ {limit} tệp",
    "lavie.classDocsSelected": "Tài liệu lớp đi kèm câu hỏi",
    "lavie.classDocsProblem":
      "Một tài liệu lớp chưa đọc được: thử lại hoặc bỏ tài liệu đó trước khi gửi.",
    "lavie.classDocNoPages":
      "Tệp cũ chưa có số trang, chưa dùng được với Lavie",
    "lavie.classDocIndexed": "Đã lập chỉ mục",
    "lavie.classDocReadHere": "Đã đọc trên máy này",
    "lavie.classDocDownloading": "Đang tải {percent}%…",
    "lavie.classDocCancel": "Hủy đọc {name}",
    "lavie.classDocError.forbidden": "Bạn không còn quyền xem tệp này",
    "lavie.classDocError.tooLarge": "Tệp quá lớn để đọc trên máy",
    "lavie.classDocError.integrity": "Tệp tải về không khớp, hãy thử lại",
    "lavie.classDocError.network": "Mất kết nối khi tải tệp",
    "lavie.classDocError.parse":
      "Không đọc được nội dung PDF (tệp có mật khẩu hoặc bị hỏng)",
    "lavie.classDocError.error": "Không đọc được tệp, hãy thử lại",
    "lavie.pdfLoading": "Đang mở tài liệu…",
    "lavie.pdfDownloading": "Đang tải tài liệu… {percent}%",
    "lavie.pdfClose": "Đóng tài liệu",
    "lavie.pdfDescription":
      "Tài liệu PDF của lớp {class}, mở ở trang được trích dẫn",
    "lavie.pdfErrorTitle": "Không mở được tài liệu",
    "lavie.pdfForbiddenTitle": "Bạn không xem được tài liệu này",
    "lavie.pdfForbiddenDescription":
      "Tài liệu đã bị gỡ khỏi lớp hoặc bạn không còn trong lớp.",
    "lavie.pdfError.forbidden": "Bạn không xem được tài liệu này.",
    "lavie.pdfError.tooLarge": "Tài liệu quá lớn để mở trong trình duyệt.",
    "lavie.pdfError.integrity":
      "Tài liệu tải về không khớp với bản trên máy chủ.",
    "lavie.pdfError.network": "Mất kết nối khi tải tài liệu.",
    "lavie.pdfError.error": "Đã có lỗi khi mở tài liệu.",
    "lavie.examLocked":
      "🔒 Lớp {class} đang trong giờ kiểm tra — Lavie tạm khóa còn {time}",
    "lavie.examLockedGeneric":
      "🔒 Một lớp của bạn đang trong giờ kiểm tra — Lavie tạm khóa còn {time}",
    "lavie.examLockedAnnounce":
      "Lớp {class} đang trong giờ kiểm tra, Lavie tạm khóa. Nội dung bạn đã nhập vẫn được giữ.",
    "lavie.examLockedFailure":
      "Lavie đang tạm khóa vì giờ kiểm tra. Nội dung bạn đã nhập vẫn được giữ.",
    "lavie.solveDisabledNotice":
      "Lớp không cho phép lời giải đầy đủ: Lavie chuyển sang Gia sư. Hãy gửi lại câu hỏi.",
    "lavie.solveLockedExam":
      "Lớp {class} đang trong giờ kiểm tra: Lavie chỉ gợi ý, không đưa lời giải đầy đủ.",
    "lavie.solveLockedClass":
      "Lớp {class} chỉ cho phép Lavie gợi ý từng bước, không đưa lời giải đầy đủ.",
    "lavie.solveLockedServer": "Lớp đã tắt lời giải đầy đủ cho học sinh.",
    "lavie.policyButton": "Chính sách Lavie",
    "lavie.policyButtonHint": "Chính sách Lavie của lớp {class}",
    "lavie.policyTitle": "Chính sách Lavie · {class}",
    "lavie.policyDescription":
      "Áp dụng cho học sinh của lớp trong mọi cuộc trò chuyện với Lavie. Giáo viên và quản lý lớp không bị giới hạn.",
    "lavie.policyLoading": "Đang tải chính sách của lớp…",
    "lavie.policyClose": "Đóng chính sách",
    "lavie.policyErrorTitle": "Không tải được chính sách",
    "lavie.policyErrorDescription": "Kiểm tra kết nối rồi thử lại.",
    "lavie.policyForbiddenTitle":
      "Chỉ giáo viên hoặc quản lý lớp mới đổi được chính sách",
    "lavie.policyForbiddenDescription": "Bạn không có quyền quản lý lớp này.",
    "lavie.policyFullSolutions": "Cho phép lời giải đầy đủ cho học sinh",
    "lavie.policyFullSolutionsHint":
      "Khi tắt, Lavie chỉ gợi ý từng bước cho học sinh của lớp; giáo viên vẫn dùng được Lời giải đầy đủ.",
    "lavie.policyLockTitle": "Khóa giờ kiểm tra",
    "lavie.policyLockOff": "Tắt",
    "lavie.policyLockOffHint": "Lavie hoạt động bình thường.",
    "lavie.policyLockHints": "Chỉ gợi ý",
    "lavie.policyLockHintsHint":
      "Học sinh vẫn hỏi được, nhưng Lavie không đưa lời giải đầy đủ.",
    "lavie.policyLockLocked": "Khóa Lavie",
    "lavie.policyLockLockedHint":
      "Học sinh của lớp không gửi được câu hỏi nào cho Lavie đến hết giờ.",
    "lavie.policyLockActiveLocked": "Lavie đang bị khóa đến {time}.",
    "lavie.policyLockActiveHints": "Lavie đang chỉ gợi ý đến {time}.",
    "lavie.policyPresetsLabel": "Khóa nhanh trong",
    "lavie.policyPreset": "{minutes} phút",
    "lavie.policyUntil": "Kết thúc lúc",
    "lavie.policyUntilHint": "Theo giờ trên máy của bạn.",
    "lavie.policyUntilMissing": "Hãy chọn thời điểm kết thúc khóa.",
    "lavie.policyUntilPast": "Thời điểm kết thúc phải ở tương lai.",
    "lavie.policyUnlockNow": "Mở khóa ngay",
    "lavie.policyInstructions": "Hướng dẫn riêng cho Lavie trong lớp",
    "lavie.policyInstructionsPlaceholder":
      "Ví dụ: Luôn yêu cầu học sinh nêu cách làm trước khi gợi ý.",
    "lavie.policyInstructionsCount": "{count}/{limit} byte.",
    "lavie.policyInstructionsHint":
      "Không ghi thông tin cá nhân của học sinh; Lavie áp dụng hướng dẫn này cho mọi cuộc trò chuyện của lớp.",
    "lavie.policyInstructionsTooLong": "Hướng dẫn dài quá {limit} byte UTF-8.",
    "lavie.policySave": "Lưu chính sách",
    "lavie.policySaving": "Đang lưu…",
    "lavie.policySaved": "Đã lưu chính sách của lớp.",
    "lavie.policySaveError.conflict":
      "Chính sách vừa được người khác thay đổi. Đã tải lại bản mới nhất, hãy kiểm tra rồi lưu lại.",
    "lavie.policySaveError.forbidden":
      "Bạn không còn quyền đổi chính sách của lớp này.",
    "lavie.policySaveError.invalid":
      "Chính sách không hợp lệ hoặc hướng dẫn bị bộ lọc an toàn từ chối.",
    "lavie.policySaveError.unavailable":
      "Lavie đang bận, chưa lưu được. Hãy thử lại sau.",
    "lavie.policySaveError.network": "Mất kết nối, chưa lưu được. Hãy thử lại.",
    "lavie.indexTitle": "Chỉ mục AI cho Tài liệu PDF lớp",
    "lavie.indexHint":
      "Lập chỉ mục một lần để học sinh hỏi theo tài liệu mà không phải tải cả tệp. Văn bản được đọc ngay trên máy bạn.",
    "lavie.indexNone": "Chưa lập chỉ mục · {pages} trang",
    "lavie.indexState": "Đã lập chỉ mục {indexed}/{pages} trang",
    "lavie.indexDone": "Đã lập chỉ mục {count} trang",
    "lavie.indexSaving": "Đang lưu chỉ mục (lô {batch}/{batches})…",
    "lavie.indexSaveFailed": "Không lưu được chỉ mục, hãy thử lại",
    "lavie.indexRun": "Lập chỉ mục AI",
    "lavie.indexUpdate": "Cập nhật",
    "lavie.indexRunFor": "Lập chỉ mục AI cho {name}",
    "lavie.indexUpdateFor": "Cập nhật chỉ mục AI cho {name}",
    "lavie.indexCancel": "Hủy",
    "lavie.shareTurn": "Gửi cho giáo viên / Chia sẻ",
    "lavie.shareArtifact": "Đưa vào lớp / Chia sẻ",
    "lavie.shareArtifactHint": "Gửi phiên bản này vào một cuộc trò chuyện",
    "lavie.shareTurnTitle": "Gửi hỏi đáp cho giáo viên / Chia sẻ",
    "lavie.shareArtifactTitle": "Đưa “{title}” vào lớp / Chia sẻ",
    "lavie.shareDescription":
      "Người nhận thấy một bản chụp của câu hỏi và câu trả lời (hoặc artifact). Cuộc trò chuyện Lavie của bạn vẫn riêng tư.",
    "lavie.shareLoading": "Đang mở hộp thoại chia sẻ…",
    "lavie.shareClose": "Đóng chia sẻ",
    "lavie.shareSearch": "Tìm cuộc trò chuyện",
    "lavie.shareTargetsLabel": "Gửi vào cuộc trò chuyện",
    "lavie.shareTargetsLoading": "Đang tải cuộc trò chuyện…",
    "lavie.shareTargetsMore": "Tải thêm cuộc trò chuyện",
    "lavie.shareTargetsEmptyTitle": "Không có cuộc trò chuyện phù hợp",
    "lavie.shareTargetsEmptyDescription":
      "Bạn chỉ gửi được vào cuộc trò chuyện riêng hoặc của lớp mà bạn được nhắn tin.",
    "lavie.shareTargetsNoMatch": "Không tìm thấy cuộc trò chuyện nào khớp.",
    "lavie.shareTargetsErrorTitle": "Không tải được cuộc trò chuyện",
    "lavie.shareTargetsErrorDescription": "Kiểm tra kết nối rồi thử lại.",
    "lavie.shareForbiddenTitle": "Bạn không dùng được tin nhắn",
    "lavie.shareForbiddenDescription":
      "Tin nhắn đang tắt trong không gian làm việc này.",
    "lavie.shareOwnClass": "Lớp của cuộc trò chuyện này",
    "lavie.shareNote": "Lời nhắn (không bắt buộc)",
    "lavie.shareNotePlaceholder":
      "Ví dụ: Em chưa hiểu bước 2, thầy/cô xem giúp em ạ.",
    "lavie.shareNoteCount": "{count}/{limit} ký tự",
    "lavie.sharePin": "Ghim lên đầu hội thoại",
    "lavie.shareCancel": "Hủy",
    "lavie.shareSend": "Gửi",
    "lavie.shareSending": "Đang gửi…",
    "lavie.shareDone": "Đã gửi vào “{title}”.",
    "lavie.shareOpen": "Mở cuộc trò chuyện",
    "lavie.shareError.missing":
      "Nội dung này không còn chia sẻ được (đã xóa hoặc chưa hoàn tất).",
    "lavie.shareError.forbidden": "Bạn không gửi được vào cuộc trò chuyện này.",
    "lavie.shareError.invalid":
      "Lời nhắn không hợp lệ hoặc bị bộ lọc an toàn từ chối.",
    "lavie.shareError.rateLimited":
      "Bạn gửi quá nhanh, hãy thử lại sau ít phút.",
    "lavie.shareError.unavailable": "Chưa gửi được, hãy thử lại sau.",
    "lavie.shareError.network": "Mất kết nối, chưa gửi được. Hãy thử lại.",
    "lavie.shareArtifactOmitted": "(Artifact không đi kèm bản chia sẻ này)",
    "lavie.shareImageOmitted":
      "(Hình minh họa do AI tạo không đi kèm bản chia sẻ này)",
    "lavie.shareViewerLoading": "Đang tải nội dung chia sẻ…",
    "lavie.shareViewerClose": "Đóng",
    "lavie.shareViewerDescription": "Bản chụp từ Lavie AI, chỉ để xem.",
    "lavie.shareViewerNote": "Lời nhắn",
    "lavie.shareViewerQuestion": "Câu hỏi",
    "lavie.shareViewerAnswer": "Lavie trả lời",
    "lavie.shareViewerMissingTitle": "Nội dung đã được thu hồi",
    "lavie.shareViewerMissingDescription":
      "Người gửi đã thu hồi hoặc xóa nội dung này.",
    "lavie.shareViewerForbiddenTitle": "Lavie AI đang tắt",
    "lavie.shareViewerForbiddenDescription":
      "Không gian làm việc này chưa bật Lavie AI nên không xem được nội dung.",
    "lavie.shareViewerErrorTitle": "Không tải được nội dung",
    "lavie.shareViewerErrorDescription": "Kiểm tra kết nối rồi thử lại.",
    "lavie.shareViewerIntegrity":
      "Nội dung không khớp với bản đã chia sẻ nên không được chạy.",
    "lavie.classroomAskTitle": "Lavie AI cho lớp",
    "lavie.classroomAskDescription":
      "Hỏi Lavie dựa trên tài liệu PDF của lớp, có trích dẫn đúng trang.",
    "lavie.classroomAsk": "Hỏi Lavie về lớp này",
    "lavie.classroomPolicy": "Chính sách Lavie của lớp",
    "lavie.speak": "Nghe câu trả lời",
    "lavie.speakStop": "Dừng đọc",
    "lavie.speakSpeed": "Tốc độ đọc: {speed}",
    "lavie.speakSpeedTitle": "Tốc độ đọc",
    "lavie.speakBlocked": "Không thể đọc to nội dung này.",
    "lavie.speakFailed": "Không phát được âm thanh. Bạn thử lại nhé.",
    "lavie.speakQuota": "Đã hết lượt đọc to lúc này. Bạn thử lại sau nhé.",
    "lavie.speakUnavailable":
      "Tính năng đọc to đang tạm thời không khả dụng. Bạn thử lại sau nhé.",
    "lavie.dictate": "Nhập bằng giọng nói",
    "lavie.talk": "Thoại trực tiếp",
    "lavie.dictationStarting": "Đang bật micrô…",
    "lavie.dictationRecording":
      "Đang ghi âm. Chọn Xác nhận ghi âm để chuyển thành chữ, hoặc nhấn Escape để hủy.",
    "lavie.dictationElapsed": "Thời gian ghi âm",
    "lavie.dictationCancel": "Hủy ghi âm",
    "lavie.dictationConfirm": "Xác nhận ghi âm",
    "lavie.dictationTranscribing": "Đang chuyển giọng nói thành chữ…",
    "lavie.dictationCancelTranscribe": "Hủy chuyển giọng nói thành chữ",
    "lavie.dictationEmpty": "Không nghe rõ lời nói, bạn thử nói lại nhé",
    "lavie.dictationInserted": "Đã thêm lời nói vào ô soạn tin.",
    "lavie.micDenied":
      "Lavie chưa được phép dùng micrô. Hãy bấm biểu tượng ổ khóa cạnh địa chỉ trang, cho phép Micrô rồi thử lại.",
    "lavie.micMissing":
      "Không tìm thấy micrô. Hãy cắm hoặc bật micrô rồi thử lại.",
    "lavie.micBusy":
      "Micrô đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.",
    "lavie.micUnsupported":
      "Trình duyệt này chưa hỗ trợ ghi âm. Hãy dùng bản mới của Chrome, Edge, Firefox hoặc Safari.",
    "lavie.micTryAgain": "Thử lại micrô",
    "lavie.voiceBadAudio":
      "Định dạng âm thanh chưa được hỗ trợ. Bạn thử ghi lại nhé.",
    "lavie.voiceBlocked": "Nội dung này không được phép.",
    "lavie.voiceBusy":
      "Đợi Lavie trả lời xong rồi hãy bắt đầu thoại trực tiếp nhé.",
    "lavie.voiceDisabled": "Tính năng giọng nói đang tắt với tài khoản này.",
    "lavie.voiceExamLocked":
      "Lớp đang trong giờ kiểm tra nên tạm khóa giọng nói.",
    "lavie.voiceMissing": "Không tìm thấy cuộc hội thoại hoặc phiên thoại này.",
    "lavie.voiceNetwork":
      "Không kết nối được với máy chủ. Bạn kiểm tra mạng rồi thử lại nhé.",
    "lavie.voiceQuota": "Đã hết thời lượng giọng nói. Bạn thử lại sau nhé.",
    "lavie.voiceQuotaRetry":
      "Đã hết thời lượng giọng nói. Có thể thử lại sau {time}.",
    "lavie.voiceQuotaExhausted":
      "Hôm nay bạn đã dùng hết thời lượng giọng nói. Làm mới sau {time}.",
    "lavie.voiceQuotaExhaustedToday":
      "Hôm nay bạn đã dùng hết thời lượng giọng nói.",
    "lavie.voiceSessionActive":
      "Bạn đang có một cuộc thoại khác. Hãy kết thúc cuộc đó rồi thử lại.",
    "lavie.voiceTooLong": "Đoạn ghi âm quá dài. Hãy nói trong vòng 2 phút.",
    "lavie.voiceUnavailable":
      "Dịch vụ giọng nói đang tạm gián đoạn. Bạn thử lại sau ít phút nhé.",
    "lavie.voiceUsageLoading": "Đang tải thời lượng giọng nói còn lại…",
    "lavie.liveLoading": "Đang mở thoại trực tiếp…",
    "lavie.liveTitle": "Thoại trực tiếp với Lavie",
    "lavie.liveDisclosure":
      "Lavie là AI · Không lưu âm thanh, chỉ lưu bản ghi chữ",
    "lavie.liveModeLabel": "Chế độ trả lời",
    "lavie.liveVoiceLabel": "Giọng của Lavie",
    "lavie.liveAllowance": "Cuộc gọi này dài tối đa {time}.",
    "lavie.liveStart": "Bắt đầu trò chuyện",
    "lavie.liveStageLabel": "Cuộc gọi với Lavie",
    "lavie.livePhaseConnecting": "Đang kết nối…",
    "lavie.livePhaseListening": "Đang nghe…",
    "lavie.livePhaseThinking": "Lavie đang suy nghĩ…",
    "lavie.livePhaseSpeaking": "Lavie đang nói…",
    "lavie.liveCaptions": "Phụ đề trực tiếp",
    "lavie.liveCaptionsEmpty": "Hãy bắt đầu nói, phụ đề sẽ hiện ở đây.",
    "lavie.liveYou": "Bạn",
    "lavie.liveLavie": "Lavie",
    "lavie.liveMute": "Tắt micrô",
    "lavie.liveUnmute": "Bật micrô",
    "lavie.liveInterrupt": "Ngắt lời",
    "lavie.liveEnd": "Kết thúc cuộc gọi",
    "lavie.liveTimerLabel": "Thời gian cuộc gọi",
    "lavie.liveSaving": "Đang lưu bản ghi…",
    "lavie.liveSaved": "Đã lưu bản ghi cuộc gọi.",
    "lavie.liveSavedAnnounce": "Đã lưu bản ghi cuộc gọi vào cuộc hội thoại.",
    "lavie.liveSaveFailed": "Chưa lưu được bản ghi.",
    "lavie.liveSaveRetry": "Lưu lại bản ghi",
    "lavie.liveDiscard": "Đóng và bỏ bản ghi",
    "lavie.liveFailed": "Không bắt đầu được cuộc gọi.",
    "lavie.liveClose": "Đóng",
    "lavie.liveCloseCall": "Đóng và kết thúc cuộc gọi",
    "lavie.toolsLabel": "Các phép tính Python",
    "lavie.toolRunning": "Đang phân tích dữ liệu bằng Python…",
    "lavie.toolCompleted": "Đã phân tích dữ liệu bằng Python",
    "lavie.toolError": "Phép tính Python chưa hoàn tất",
    "lavie.toolTimedOut": "Phép tính Python quá thời gian",
    "lavie.toolRound": "Lượt {round}/3",
    "lavie.toolDuration": "{seconds} giây",
    "lavie.toolPurpose": "Mục đích",
    "lavie.toolCode": "Mã Python",
    "lavie.toolStdout": "Kết quả in ra",
    "lavie.toolStderr": "Thông báo lỗi",
    "lavie.toolNoOutput": "Chương trình không in ra gì.",
    "lavie.toolTruncated":
      "Kết quả quá dài nên chỉ giữ lại phần đầu (tối đa 64 KiB kết quả, 16 KiB lỗi).",
    "lavie.toolSubmitFailed":
      "Không gửi được kết quả cho Lavie; câu trả lời có thể dừng giữa chừng.",
    "lavie.toolCancelled": "Phép tính đã dừng.",
    "lavie.toolFrameTitle": "Hộp cát chạy Python của Lavie",
    "lavie.imageToggle": "Tạo ảnh",
    "lavie.imageToggleLabel": "Tạo ảnh minh họa bằng AI",
    "lavie.imageChip": "Tạo ảnh · {ratio}",
    "lavie.imageOff": "Tắt chế độ tạo ảnh",
    "lavie.imageRatioLabel": "Tỉ lệ ảnh",
    "lavie.imageRatioSquare": "Vuông",
    "lavie.imageRatioLandscape": "Ngang",
    "lavie.imageRatioPortrait": "Dọc",
    "lavie.imageRemaining": "Còn {count}/{limit} ảnh hôm nay",
    "lavie.imagePlaceholder": "Mô tả hình minh họa bạn muốn tạo…",
    "lavie.imageNeedsText": "Hãy mô tả hình bạn muốn tạo trước khi gửi.",
    "lavie.imageLockedExam": "Không thể tạo ảnh trong giờ kiểm tra.",
    "lavie.imageLockedBusy": "Đợi Lavie trả lời xong rồi mới tạo ảnh được.",
    "lavie.imageUsageLoading": "Đang tải số lượt tạo ảnh còn lại…",
    "lavie.imageQuotaExhausted":
      "Bạn đã dùng hết {limit} lượt tạo ảnh hôm nay. Lượt mới có lại lúc {time}.",
    "lavie.imageQuotaExhaustedToday":
      "Bạn đã dùng hết lượt tạo ảnh hôm nay. Hãy thử lại vào ngày mai.",
    "lavie.imageModeOn": "Đã bật chế độ tạo ảnh, tỉ lệ {ratio}.",
    "lavie.imageModeOff": "Đã tắt chế độ tạo ảnh.",
    "lavie.imageGenerating": "Đang tạo ảnh minh họa…",
    "lavie.imageBadge": "Ảnh do AI tạo",
    "lavie.imageAlt": "Hình minh họa do AI tạo, tỉ lệ {ratio}",
    "lavie.imageMeta": "{width}×{height} px · {ratio} · {size}",
    "lavie.imageOpen": "Phóng to ảnh do AI tạo",
    "lavie.imageLoading": "Đang tải ảnh do AI tạo…",
    "lavie.imageLoadFailed": "Không tải được ảnh.",
    "lavie.imageReload": "Tải lại ảnh do AI tạo",
    "lavie.imageDownload": "Tải PNG",
    "lavie.imageDownloadLabel": "Tải ảnh do AI tạo xuống (PNG)",
    "lavie.imageDownloadFailed": "Không tải xuống được ảnh. Bạn thử lại nhé.",
    "lavie.imageRegenerate": "Tạo lại",
    "lavie.imageRegenerateLabel": "Tạo lại ảnh với tỉ lệ {ratio}",
    "lavie.imageEdit": "Chỉnh sửa",
    "lavie.imageEditLabel": "Sửa mô tả rồi tạo ảnh mới",
    "lavie.imageEditReady":
      "Mô tả đã ở ô nhập, chế độ tạo ảnh {ratio} đang bật.",
    "lavie.imageLightboxTitle": "Ảnh do AI tạo · {ratio}",
    "lavie.imageLightboxClose": "Đóng ảnh",
    "lavie.imageSuggestionConfirm": "Tạo ảnh minh họa",
    "lavie.imageSuggestionLabel":
      "Tạo ảnh minh họa: đưa câu hỏi vào ô nhập và bật chế độ tạo ảnh",
    // LAVIE-07B: skills, class action proposals, memory and notebook.
    "lavie.skillsLabel": "Kỹ năng Lavie đã dùng",
    "lavie.skillSchedule": "Lịch sắp tới",
    "lavie.skillClasses": "Lớp của bạn",
    "lavie.skillBoard": "Ghim & bình chọn của lớp",
    "lavie.skillCount": "{count} mục",
    "lavie.skillDenied": "không có quyền",
    "lavie.skillFailed": "không đọc được",
    "lavie.actionKindAnnouncement": "Đề xuất thông báo lớp",
    "lavie.actionKindPoll": "Đề xuất bình chọn",
    "lavie.actionKindSession": "Đề xuất buổi học",
    "lavie.actionPending": "Chờ bạn xác nhận",
    "lavie.actionConfirmed": "✓ Đã xác nhận",
    "lavie.actionDismissed": "Đã bỏ qua",
    "lavie.actionTarget": "Lớp: {class}",
    "lavie.actionTargetUnknown": "Lớp không còn trong danh sách của bạn",
    "lavie.actionEdit": "Chỉnh sửa",
    "lavie.actionEditCancel": "Hủy sửa",
    "lavie.actionConfirm": "Xác nhận",
    "lavie.actionConfirming": "Đang xác nhận…",
    "lavie.actionDismiss": "Bỏ qua",
    "lavie.actionDismissing": "Đang bỏ qua…",
    "lavie.actionConfirmedAnnounce": "Đã xác nhận đề xuất hành động.",
    "lavie.actionDismissedAnnounce": "Đã bỏ qua đề xuất hành động.",
    "lavie.actionOpenClass": "Mở lớp",
    "lavie.actionOpenCalendar": "Mở lịch",
    "lavie.actionPinned": "Ghim khi đăng",
    "lavie.actionPollNote": "Bình chọn ẩn danh · Chọn 1 phương án",
    "lavie.actionTimezone": "Giờ theo múi {zone}",
    "lavie.actionFieldTitleOptional": "Tiêu đề (không bắt buộc)",
    "lavie.actionFieldContent": "Nội dung",
    "lavie.actionFieldPin": "Ghim lên đầu lớp",
    "lavie.actionFieldQuestion": "Câu hỏi",
    "lavie.actionFieldOptions": "Phương án ({min}–{max})",
    "lavie.actionFieldOption": "Phương án {index}",
    "lavie.actionOptionAdd": "Thêm phương án",
    "lavie.actionOptionRemove": "Xóa phương án {index}",
    "lavie.actionFieldSessionTitle": "Tên buổi học",
    "lavie.actionFieldStart": "Bắt đầu",
    "lavie.actionFieldEnd": "Kết thúc",
    "lavie.actionProblemTitle":
      "Tiêu đề tối đa 120 ký tự (buổi học phải có tiêu đề).",
    "lavie.actionProblemContent": "Nội dung cần 1–3000 ký tự.",
    "lavie.actionProblemQuestion": "Câu hỏi cần 1–200 ký tự.",
    "lavie.actionProblemOption": "Mỗi phương án cần 1–120 ký tự.",
    "lavie.actionProblemOptionCount": "Cần từ 2 đến 10 phương án.",
    "lavie.actionProblemOptionDuplicate":
      "Các phương án không được trùng nhau.",
    "lavie.actionProblemStart": "Thời điểm bắt đầu chưa hợp lệ.",
    "lavie.actionProblemEnd": "Thời điểm kết thúc chưa hợp lệ.",
    "lavie.actionProblemRange": "Kết thúc phải sau bắt đầu, tối đa 24 giờ.",
    "lavie.actionErrorForbidden":
      "Bạn không có quyền thực hiện hành động này trong lớp.",
    "lavie.actionErrorExam":
      "Lớp đang trong giờ kiểm tra nên chưa thể xử lý đề xuất.",
    "lavie.actionErrorDecided": "Đề xuất này đã được xử lý trước đó.",
    "lavie.actionErrorConflict":
      "Không thực hiện được do xung đột (trùng lịch hoặc đã đủ số ghim). Hãy chỉnh sửa rồi thử lại.",
    "lavie.actionErrorBlocked":
      "Nội dung bị bộ lọc an toàn chặn. Hãy chỉnh sửa rồi thử lại.",
    "lavie.actionErrorInvalid":
      "Dữ liệu chưa hợp lệ. Hãy kiểm tra lại các trường.",
    "lavie.actionErrorMissing": "Không còn tìm thấy đề xuất hoặc lớp này.",
    "lavie.actionErrorUnavailable":
      "Dịch vụ tạm thời không phản hồi. Hãy thử lại sau.",
    "lavie.actionErrorNetwork":
      "Không kết nối được. Kiểm tra mạng rồi thử lại.",
    "lavie.actionLockedExam":
      "Lớp {class} đang trong giờ kiểm tra: tạm khóa đề xuất hành động và gợi ý hỏi tiếp.",
    "lavie.actionLockedExamGeneric":
      "Đang trong giờ kiểm tra: tạm khóa đề xuất hành động và gợi ý hỏi tiếp.",
    "lavie.shareActionOmitted":
      "(Đề xuất hành động trong lớp không đi kèm bản chia sẻ này)",
    "lavie.followUpLabel": "Gợi ý hỏi tiếp",
    "lavie.followUpFilled": "Đã đưa gợi ý vào ô nhập.",
    "lavie.learningClose": "Đóng",
    "lavie.learningErrorVersion":
      "Dữ liệu vừa thay đổi ở nơi khác; đã tải lại bản mới nhất.",
    "lavie.learningErrorBlocked":
      "Nội dung bị bộ lọc an toàn chặn. Hãy viết lại.",
    "lavie.learningErrorInvalid":
      "Nội dung chưa hợp lệ. Kiểm tra độ dài và ký tự.",
    "lavie.learningErrorForbidden": "Bạn không có quyền dùng tính năng này.",
    "lavie.learningErrorMissing":
      "Mục này không còn tồn tại; danh sách đã được tải lại.",
    "lavie.learningErrorUnavailable":
      "Dịch vụ tạm thời không phản hồi. Hãy thử lại sau.",
    "lavie.learningErrorNetwork":
      "Không kết nối được. Kiểm tra mạng rồi thử lại.",
    "lavie.subjectLabel": "Môn",
    "lavie.subjectFilter": "Lọc theo môn",
    "lavie.subjectAll": "Tất cả môn",
    "lavie.subjectMath": "Toán",
    "lavie.subjectPhysics": "Vật lý",
    "lavie.subjectChemistry": "Hóa học",
    "lavie.subjectBiology": "Sinh học",
    "lavie.subjectLiterature": "Ngữ văn",
    "lavie.subjectEnglish": "Tiếng Anh",
    "lavie.subjectHistory": "Lịch sử",
    "lavie.subjectGeography": "Địa lý",
    "lavie.subjectInformatics": "Tin học",
    "lavie.subjectGeneral": "Chung",
    "lavie.memoryButton": "Bộ nhớ học tập",
    "lavie.memoryOn": "Bật",
    "lavie.memoryOff": "Tắt",
    "lavie.memoryTitle": "Bộ nhớ học tập",
    "lavie.memoryPrivacy":
      "Mặc định tắt. Khi bật, Lavie chỉ ghi nhớ các ghi chú học tập bạn cho phép và bạn có thể tắt hoặc xóa bất cứ lúc nào.",
    "lavie.memoryLoading": "Đang tải Bộ nhớ học tập",
    "lavie.memoryErrorTitle": "Không tải được Bộ nhớ",
    "lavie.memoryErrorDescription": "Đã có lỗi khi tải Bộ nhớ học tập.",
    "lavie.memoryForbiddenTitle": "Không thể mở Bộ nhớ",
    "lavie.memorySwitch": "Cho phép Lavie dùng Bộ nhớ học tập",
    "lavie.memoryOnHint":
      "Lavie dùng các ghi chú đang bật để cá nhân hóa câu trả lời.",
    "lavie.memoryOffHint":
      "Lavie không dùng ghi chú nào khi trả lời. Bạn vẫn có thể chuẩn bị ghi chú trước.",
    "lavie.memoryTurnedOn": "Đã bật Bộ nhớ học tập.",
    "lavie.memoryTurnedOff": "Đã tắt Bộ nhớ học tập.",
    "lavie.memoryAddTitle": "Thêm ghi chú học tập",
    "lavie.memoryContentLabel": "Ghi chú",
    "lavie.memoryContentPlaceholder":
      "Ví dụ: Mình hay quên đổi dấu khi chuyển vế.",
    "lavie.memoryAdd": "Thêm ghi chú",
    "lavie.memoryAdded": "Đã thêm ghi chú.",
    "lavie.memoryErrorLimit":
      "Bộ nhớ đã đủ 50 ghi chú. Hãy xóa bớt trước khi thêm.",
    "lavie.memoryListTitle": "Ghi chú ({count}/50)",
    "lavie.memoryEmpty":
      "Chưa có ghi chú nào. Thêm điều bạn muốn Lavie ghi nhớ khi học cùng bạn.",
    "lavie.memoryEmptyFilter": "Không có ghi chú nào ở môn này.",
    "lavie.memoryItemSwitch": "Dùng ghi chú môn {subject}",
    "lavie.memoryItemOn": "Đã bật ghi chú.",
    "lavie.memoryItemOff": "Đã tắt ghi chú.",
    "lavie.memoryEdit": "Sửa ghi chú",
    "lavie.memorySave": "Lưu",
    "lavie.memorySaved": "Đã lưu ghi chú.",
    "lavie.memoryDelete": "Xóa ghi chú",
    "lavie.memoryDeleted": "Đã xóa ghi chú.",
    "lavie.memoryClearAll": "Xóa tất cả bộ nhớ",
    "lavie.memoryClearConfirm":
      "Xóa vĩnh viễn {count} ghi chú? Thao tác này không thể hoàn tác.",
    "lavie.memoryClearConfirmButton": "Xóa tất cả",
    "lavie.memoryCleared": "Đã xóa {count} ghi chú.",
    "lavie.notebookButton": "Sổ lỗi sai",
    "lavie.notebookDueBadge": "{count} mục cần ôn hôm nay",
    "lavie.notebookTitle": "Sổ lỗi sai",
    "lavie.notebookDescription":
      "Chỉ bạn xem được. Ôn lại đúng lúc để nhớ lâu.",
    "lavie.notebookLoading": "Đang tải Sổ lỗi sai",
    "lavie.notebookErrorTitle": "Không tải được Sổ lỗi sai",
    "lavie.notebookErrorDescription": "Đã có lỗi khi tải Sổ lỗi sai.",
    "lavie.notebookForbiddenTitle": "Không thể mở Sổ lỗi sai",
    "lavie.notebookTabsLabel": "Lọc Sổ lỗi sai",
    "lavie.notebookTabDue": "Cần ôn hôm nay ({count})",
    "lavie.notebookTabAll": "Tất cả",
    "lavie.notebookTabArchived": "Đã lưu trữ",
    "lavie.notebookEmptyDueTitle": "Hôm nay không có mục cần ôn",
    "lavie.notebookEmptyDue": "Bạn đã ôn hết các mục của hôm nay.",
    "lavie.notebookEmptyAllTitle": "Sổ lỗi sai đang trống",
    "lavie.notebookEmptyAll":
      "Khi Gia sư phát hiện lỗi sai hoặc bạn tự ghi lại, mục đó sẽ xuất hiện ở đây.",
    "lavie.notebookEmptyArchivedTitle": "Chưa có mục lưu trữ",
    "lavie.notebookEmptyArchived": "Các mục bạn lưu trữ sẽ nằm ở đây.",
    "lavie.notebookEmptyFilter": "Không có mục nào ở môn này.",
    "lavie.notebookMore": "Tải thêm",
    "lavie.notebookDueToday": "Cần ôn hôm nay",
    "lavie.notebookNextReview": "Ôn tiếp: {date}",
    "lavie.notebookArchivedNote": "Đã lưu trữ · không nhắc ôn",
    "lavie.masteryLabel": "Mức thành thạo {level}/3",
    "lavie.mistakeSavedStrip": "Đã lưu vào Sổ lỗi sai: {topic}",
    "lavie.mistakeCapture": "Ghi vào Sổ lỗi sai",
    "lavie.mistakeCaptureTitle": "Ghi vào Sổ lỗi sai",
    "lavie.mistakeCaptureHint":
      "Kiểm tra bản nháp, viết lại lỗi bạn đã mắc rồi lưu. Chỉ bạn xem được Sổ lỗi sai.",
    "lavie.mistakeCaptureLoading": "Đang mở biểu mẫu Sổ lỗi sai",
    "lavie.mistakeCaptureSave": "Lưu vào Sổ lỗi sai",
    "lavie.mistakeTopic": "Chủ đề",
    "lavie.mistakePrompt": "Đề bài",
    "lavie.mistakeSummary": "Lỗi sai",
    "lavie.mistakeSummaryPlaceholder":
      "Mình đã sai ở đâu? Ví dụ: cộng thẳng tử với tử, mẫu với mẫu.",
    "lavie.mistakeHint": "Gợi ý khắc phục",
    "lavie.mistakeHintReveal": "Xem gợi ý khắc phục",
    "lavie.mistakeFieldInvalid": "{field}: cần 1–{limit} ký tự.",
    "lavie.mistakeErrorDuplicate": "Câu trả lời này đã có trong Sổ lỗi sai.",
    "lavie.mistakePractice": "Luyện lại cùng Gia sư",
    "lavie.mistakeArchive": "Lưu trữ",
    "lavie.mistakeArchived": "Đã lưu trữ mục này.",
    "lavie.mistakeRestore": "Bỏ lưu trữ",
    "lavie.mistakeRestored": "Đã đưa mục trở lại danh sách ôn.",
    "lavie.mistakeDelete": "Xóa",
    "lavie.mistakeDeleteConfirm": "Xóa vĩnh viễn mục này?",
    "lavie.mistakeDeleteYes": "Xóa vĩnh viễn",
    "lavie.mistakeDeleted": "Đã xóa mục khỏi Sổ lỗi sai.",
    "lavie.reviewLabel": "Đánh giá lần ôn",
    "lavie.reviewAgain": "Ôn lại ngày mai",
    "lavie.reviewGood": "Đã nhớ",
    "lavie.reviewMastered": "Thành thạo",
    "lavie.reviewDone": "Đã ghi nhận “{outcome}”. Lần ôn tiếp: {date}.",
    "lavie.practiceLockedExam":
      "Lớp {class} đang trong giờ kiểm tra: tạm khóa luyện tập cùng Gia sư.",
    "lavie.practicePrompt":
      "Mình từng sai ở chủ đề “{topic}”: {mistake} Hãy cho mình một bài tập tương tự (chưa kèm lời giải) để luyện lại.",
  },
  en: {
    "privateAlpha.loading": "Loading Private Alpha enrollment",
    "privateAlpha.forbiddenTitle": "Private Alpha enrollment unavailable",
    "privateAlpha.forbiddenDescription":
      "You do not have permission to view this workspace's Private Alpha enrollment.",
    "privateAlpha.errorTitle": "Private Alpha enrollment unavailable",
    "privateAlpha.errorDescription":
      "We could not load the enrollment status. Check the connection and try again.",
    "privateAlpha.enrollSuccess": "The workspace joined Private Alpha.",
    "privateAlpha.withdrawSuccess": "The workspace left Private Alpha.",
    "privateAlpha.kicker": "Controlled trial",
    "privateAlpha.title": "Whiteboard Private Alpha",
    "privateAlpha.description":
      "Manage this workspace's enrollment in the whiteboard trial.",
    "privateAlpha.statusActive": "Enrolled",
    "privateAlpha.statusWithdrawn": "Withdrawn",
    "privateAlpha.statusNotEnrolled": "Not enrolled",
    "privateAlpha.noticeTitle": "Private Alpha terms",
    "privateAlpha.noticeDescription":
      "Before enrolling, confirm that the workspace accepts these operating limits.",
    "privateAlpha.limitSingleInstance":
      "One Render Free instance with no HA or multi-region deployment.",
    "privateAlpha.limitColdStart":
      "Cold starts and short interruptions may occur; whiteboard stays force-off after quota exhaustion.",
    "privateAlpha.limitSynthetic":
      "Use synthetic or suitable private-alpha data only; do not enter sensitive learner data.",
    "privateAlpha.limitAccessibility":
      "Use keyboard/NVDA and “Read whiteboard as text” when a semantic view is needed.",
    "privateAlpha.support": "Open Private Alpha support",
    "privateAlpha.acceptedAt": "Enrolled at:",
    "privateAlpha.withdrawnAt": "Withdrawn at:",
    "privateAlpha.acceptanceLabel":
      "I have read and accept the Private Alpha terms.",
    "privateAlpha.acceptanceDescription":
      "Confirm the free-tier limits, possible interruptions, synthetic data, and force-off plan.",
    "privateAlpha.conflict":
      "The enrollment changed elsewhere. Load the latest status before trying again.",
    "privateAlpha.updateForbidden":
      "You do not have permission to change Private Alpha enrollment.",
    "privateAlpha.updateError":
      "We could not update Private Alpha enrollment. Try again.",
    "privateAlpha.reload": "Load latest",
    "privateAlpha.saving": "Saving…",
    "privateAlpha.withdraw": "Leave Private Alpha",
    "privateAlpha.enroll": "Join Private Alpha",
    "whiteboard.openTool": "Open whiteboard",
    "whiteboard.title": "Classroom whiteboard",
    "whiteboard.loading": "Checking whiteboard access…",
    "whiteboard.empty": "This classroom does not have a whiteboard yet.",
    "whiteboard.prepare": "Prepare whiteboard",
    "whiteboard.preparing": "Preparing…",
    "whiteboard.retry": "Retry",
    "whiteboard.error": "The whiteboard could not be loaded. Try again.",
    "whiteboard.featureOff":
      "Whiteboard is currently off for this environment.",
    "whiteboard.forbidden": "You do not have access to this whiteboard.",
    "whiteboard.mutationError":
      "The whiteboard could not be updated. Refresh its state and try again.",
    "whiteboard.open": "Open and present",
    "whiteboard.suspend": "Suspend",
    "whiteboard.resume": "Resume",
    "whiteboard.close": "End whiteboard",
    "whiteboard.moreActions": "Whiteboard options",
    "whiteboard.engineLoading": "Loading drawing tools…",
    "whiteboard.engineError": "The drawing tools could not connect.",
    "whiteboard.readOnly": "View only",
    "whiteboard.canvasLabel": "Interactive whiteboard canvas",
    "whiteboard.readSemantic": "Read whiteboard as text",
    "whiteboard.menu": "Whiteboard menu",
    "whiteboard.footerControls": "Whiteboard controls",
    "whiteboard.paper.trigger": "Paper: {mode}",
    "whiteboard.paper.readOnly": "Paper: {mode}",
    "whiteboard.paper.dialogLabel": "Choose paper style",
    "whiteboard.paper.title": "Paper style",
    "whiteboard.paper.toneLabel": "Paper background",
    "whiteboard.paper.light": "Light",
    "whiteboard.paper.dark": "Dark",
    "whiteboard.paper.fixedHint":
      "Blueprint and Blackboard always keep their own surface colour.",
    "whiteboard.paper.modesLabel": "Paper type",
    "whiteboard.paper.mode.plain": "Plain Whiteboard",
    "whiteboard.paper.mode.lined": "Lined",
    "whiteboard.paper.mode.grid": "Grid",
    "whiteboard.paper.mode.notebook": "Notebook",
    "whiteboard.paper.mode.dots": "Dots",
    "whiteboard.paper.mode.music": "Music Sheet",
    "whiteboard.paper.mode.canvas": "Art Canvas",
    "whiteboard.paper.mode.blueprint": "Blueprint",
    "whiteboard.paper.mode.blackboard": "Blackboard",
    "whiteboard.semanticTitle": "Whiteboard text representation",
    "whiteboard.semanticDescription":
      "The canvas is the visual surface. This structured list is the reading alternative generated from the same whiteboard data.",
    "whiteboard.semanticPage": "Page",
    "whiteboard.semanticElements": "elements",
    "whiteboard.semanticNavigation": "Whiteboard content navigation",
    "whiteboard.semanticPrevious": "Previous page",
    "whiteboard.semanticNext": "Next page",
    "whiteboard.focusCanvas": "Move focus to drawing canvas",
    "whiteboard.semanticEmpty": "The whiteboard is empty.",
    "whiteboard.semanticClose": "Close text view",
    "whiteboard.trialInfo": "Trial info",
    "whiteboard.untitledElement": "unlabelled element",
    "whiteboard.status.created": "Prepared",
    "whiteboard.status.open": "Presenting",
    "whiteboard.status.suspended": "Suspended",
    "whiteboard.status.closed": "Ended",
    "whiteboard.state.created":
      "The whiteboard is ready for a teacher to open.",
    "whiteboard.state.open": "The whiteboard is open.",
    "whiteboard.state.suspended": "The whiteboard is suspended.",
    "whiteboard.state.closed": "The whiteboard has ended.",
    "whiteboard.connection.connecting": "Connecting to the whiteboard…",
    "whiteboard.connection.connected": "Whiteboard connected.",
    "whiteboard.connection.reconnecting":
      "Restoring the whiteboard connection…",
    "whiteboard.connection.failed": "The whiteboard connection failed.",
    "whiteboard.privateAlpha.badge": "Private Alpha",
    "whiteboard.privateAlpha.title": "Whiteboard trial guidance",
    "whiteboard.privateAlpha.summary":
      "This whiteboard is in an internal trial. Save or export important content before the lesson ends.",
    "whiteboard.privateAlpha.limits":
      "Limits: 2 documents, 10 concurrent connections, 64 MiB per document, and 600 operations/minute.",
    "whiteboard.privateAlpha.runtimeLimits":
      "Render Free can cold-start, briefly interrupt service, and provides no HA.",
    "whiteboard.privateAlpha.accessibility":
      "Use Tab and keyboard shortcuts; choose “Read whiteboard as text” for the semantic representation.",
    "whiteboard.privateAlpha.dataCaution":
      "Use synthetic or private-alpha-appropriate data only; do not enter sensitive student information.",
    "whiteboard.privateAlpha.teacherQuickStart": "Teacher quick-start",
    "whiteboard.privateAlpha.teacherStepPrepare":
      "Prepare and open the board, then confirm the expected edit or view-only capability.",
    "whiteboard.privateAlpha.teacherStepPresent":
      "Teach while monitoring connection status; suspend before a planned interruption.",
    "whiteboard.privateAlpha.teacherStepFinish":
      "Export or snapshot content that must be retained, then close the board when the lesson ends.",
    "whiteboard.privateAlpha.support": "Open Private Alpha support",
    "whiteboard.privateAlpha.supportAria":
      "Open support and report a Private Alpha whiteboard issue",
    "calendar.participation.title": "Attendees",
    "calendar.participation.description":
      "RSVP status for this learning session. Contact and delivery data is never shown here.",
    "calendar.participation.loading": "Loading attendees...",
    "calendar.participation.loadError":
      "Attendance details could not be loaded. Try again.",
    "calendar.participation.concealed":
      "Attendance details are unavailable to the current session.",
    "calendar.participation.count": "{count} internal attendees",
    "calendar.participation.empty": "No internal attendees yet.",
    "calendar.participation.listLabel": "Internal attendees",
    "calendar.participation.you": "You",
    "calendar.participation.internalUser": "User …{id}",
    "calendar.participation.notInvited":
      "You do not have an RSVP request for this session.",
    "calendar.participation.yourResponse": "Your response",
    "calendar.participation.responseRequested":
      "The organizer is waiting for your response.",
    "calendar.participation.responseNotRequested":
      "This session does not request a response.",
    "calendar.participation.responseChoices": "Choose your RSVP response",
    "calendar.participation.rsvp.needsAction": "No response",
    "calendar.participation.rsvp.accepted": "Accept",
    "calendar.participation.rsvp.tentative": "Tentative",
    "calendar.participation.rsvp.declined": "Decline",
    "calendar.participation.role.required": "Required",
    "calendar.participation.role.optional": "Optional",
    "calendar.participation.businessRole.organizer": "Organizer",
    "calendar.participation.businessRole.teacher": "Teacher",
    "calendar.participation.businessRole.coTeacher": "Co-teacher",
    "calendar.participation.businessRole.teachingAssistant":
      "Teaching assistant",
    "calendar.participation.businessRole.student": "Student",
    "calendar.participation.saved": "Response saved.",
    "calendar.participation.conflict":
      "The invitation changed elsewhere. Reload it before responding.",
    "calendar.participation.saveError":
      "Your response could not be saved. Try again.",
    "calendar.participation.reload": "Reload invitation",
    "calendar.audienceEditor.title": "Manage attendees",
    "calendar.audienceEditor.description":
      "Choose active class members. External recipients and email addresses are not added here.",
    "calendar.audienceEditor.selectedCount": "{count} selected",
    "calendar.audienceEditor.searchForm": "Search class members",
    "calendar.audienceEditor.searchLabel": "Find a member",
    "calendar.audienceEditor.searchPlaceholder": "Search by name",
    "calendar.audienceEditor.searchAction": "Search",
    "calendar.audienceEditor.requestResponses": "Request RSVP responses",
    "calendar.audienceEditor.requestResponsesHint":
      "Attendees can accept, respond tentatively, or decline.",
    "calendar.audienceEditor.limit":
      "A session can have at most {count} attendees.",
    "calendar.audienceEditor.loading": "Loading the active class roster...",
    "calendar.audienceEditor.loadError":
      "The active class roster could not be loaded. Try again.",
    "calendar.audienceEditor.accessChanged":
      "Your access to view or manage the class roster has changed.",
    "calendar.audienceEditor.empty": "No matching active class members.",
    "calendar.audienceEditor.rosterLabel": "Class members available to invite",
    "calendar.audienceEditor.roleChoices": "Attendance role for {name}",
    "calendar.audienceEditor.loadMore": "Load more members",
    "calendar.audienceEditor.loadingMore": "Loading more...",
    "calendar.audienceEditor.save": "Save attendees",
    "calendar.audienceEditor.saving": "Saving...",
    "calendar.audienceEditor.saved": "Attendees updated.",
    "calendar.audienceEditor.conflict":
      "The attendee list changed elsewhere. Reload it before saving.",
    "calendar.audienceEditor.saveError":
      "The attendee list could not be saved. Try again.",
    "calendar.audienceEditor.reload": "Reload attendee list",
    "calendar.audienceEditor.externalTitle": "External guests",
    "calendar.audienceEditor.externalDescription":
      "Add people without a TutorHub account. They receive only the minimum event details and a private RSVP link.",
    "calendar.audienceEditor.externalForm": "Add an external guest",
    "calendar.audienceEditor.externalName": "Display name",
    "calendar.audienceEditor.externalEmail": "Email",
    "calendar.audienceEditor.externalRole": "Attendance role",
    "calendar.audienceEditor.externalAdd": "Add guest",
    "calendar.audienceEditor.externalDuplicate":
      "This email is already in the external guest list.",
    "calendar.audienceEditor.externalInvalid":
      "Enter a display name and a valid email address.",
    "calendar.audienceEditor.externalEmpty": "No external guests yet.",
    "calendar.audienceEditor.externalList": "External guest list",
    "calendar.audienceEditor.externalRemove": "Remove {name}",
    "calendar.audienceEditor.remove": "Remove",
    "calendar.externalRSVP.kicker": "TutorHub calendar invitation",
    "calendar.externalRSVP.title": "Respond to invitation",
    "calendar.externalRSVP.loading": "Loading the invitation...",
    "calendar.externalRSVP.unavailableTitle": "Invitation unavailable",
    "calendar.externalRSVP.unavailableDescription":
      "This link may be expired, revoked, or superseded. Ask the organizer to send the invitation again.",
    "calendar.externalRSVP.loadErrorTitle": "Could not load the invitation",
    "calendar.externalRSVP.loadErrorDescription":
      "Check your connection and try again. TutorHub does not expose sensitive error details here.",
    "calendar.externalRSVP.eventLabel": "Event",
    "calendar.externalRSVP.timeLabel": "Time",
    "calendar.externalRSVP.timezoneLabel": "Event timezone",
    "calendar.externalRSVP.currentLabel": "Current response",
    "calendar.externalRSVP.confirmation":
      "I confirm this is my response to this invitation.",
    "calendar.externalRSVP.confirmationHint":
      "Submit only after reviewing the event and your choice below.",
    "calendar.externalRSVP.choiceLabel": "Choose a response",
    "calendar.externalRSVP.noteLabel": "Note (optional)",
    "calendar.externalRSVP.noteHint": "Up to 500 characters.",
    "calendar.externalRSVP.submit": "Send response",
    "calendar.externalRSVP.submitting": "Sending...",
    "calendar.externalRSVP.savedTitle": "Response saved",
    "calendar.externalRSVP.savedDescription":
      "Your choice has been updated for the organizer.",
    "calendar.externalRSVP.conflict":
      "The invitation changed. Open the latest invitation before responding.",
    "calendar.externalRSVP.saveError":
      "Your response could not be saved. Try again later.",
    "calendar.externalRSVP.responseClosed":
      "The organizer is not requesting a response for this invitation.",
    "availabilityPoll.public.kicker": "TutorHub availability poll",
    "availabilityPoll.public.pageTitle": "Choose a suitable time",
    "availabilityPoll.public.loading": "Loading the availability poll...",
    "availabilityPoll.public.unavailableTitle": "Poll unavailable",
    "availabilityPoll.public.unavailableDescription":
      "This link may be expired, revoked, or no longer valid. Ask the organizer to send a new link.",
    "availabilityPoll.public.loadErrorTitle": "Could not load the poll",
    "availabilityPoll.public.loadErrorDescription":
      "Check your connection and try again. TutorHub does not expose sensitive error details here.",
    "availabilityPoll.public.descriptionFallback":
      "Choose how well each time slot works for you.",
    "availabilityPoll.public.deadline": "Response deadline",
    "availabilityPoll.public.timezone": "Time zone",
    "availabilityPoll.public.slotChoices": "Availability for {time}",
    "availabilityPoll.public.preferred": "Preferred",
    "availabilityPoll.public.available": "Available",
    "availabilityPoll.public.unavailable": "Unavailable",
    "availabilityPoll.public.responseHint":
      "On desktop, press and drag to paint multiple slots. You can also use Tab and the arrow keys. Only time slots you select are submitted.",
    "availabilityPoll.public.summary": "Group fit",
    "availabilityPoll.public.aggregate.low": "Low fit",
    "availabilityPoll.public.aggregate.medium": "Good fit",
    "availabilityPoll.public.aggregate.high": "Great fit",
    "availabilityPoll.public.aggregate.withheld":
      "More responses are needed before a group result is shown.",
    "availabilityPoll.public.noSlotsTitle": "No time slots yet",
    "availabilityPoll.public.noSlotsDescription":
      "The organizer has not added any time slots to respond to.",
    "availabilityPoll.public.closed":
      "This poll is closed and no longer accepts responses.",
    "availabilityPoll.public.cancelled": "This poll has been cancelled.",
    "availabilityPoll.public.finalized":
      "This poll is complete and the organizer has selected an outcome.",
    "availabilityPoll.public.submit": "Save choices",
    "availabilityPoll.public.submitting": "Saving...",
    "availabilityPoll.public.selectOne":
      "Choose at least one time slot before saving.",
    "availabilityPoll.public.saved": "Your choices have been saved.",
    "availabilityPoll.public.conflict":
      "The response or poll changed. Reload it before saving.",
    "availabilityPoll.public.saveError":
      "Your choices could not be saved. Try again later.",
    "availabilityPoll.public.reload": "Reload poll",
    "calendar.schedulingAssistant.title": "Scheduling Assistant",
    "calendar.schedulingAssistant.description":
      "Find a suitable time from privacy-safe free/busy status and working hours.",
    "calendar.schedulingAssistant.private": "Status only",
    "calendar.schedulingAssistant.searchForm": "Find-a-time options",
    "calendar.schedulingAssistant.range": "Search range",
    "calendar.schedulingAssistant.rangeDays": "{count} days",
    "calendar.schedulingAssistant.step": "Time step",
    "calendar.schedulingAssistant.minutes": "{count} minutes",
    "calendar.schedulingAssistant.duration": "Duration: {count} minutes",
    "calendar.schedulingAssistant.search": "Find available times",
    "calendar.schedulingAssistant.searching": "Finding available times...",
    "calendar.schedulingAssistant.noParticipants":
      "Add at least one attendee before finding a time.",
    "calendar.schedulingAssistant.invalidDuration":
      "Session duration must be between 15 and 480 minutes.",
    "calendar.schedulingAssistant.error":
      "Free/busy availability could not be checked. Try again.",
    "calendar.schedulingAssistant.resultCount":
      "{count} suggested times found.",
    "calendar.schedulingAssistant.primaryTimezone": "Primary timezone",
    "calendar.schedulingAssistant.secondaryTimezone": "Secondary timezone",
    "calendar.schedulingAssistant.participantSummary":
      "Availability details for {count} attendees",
    "calendar.schedulingAssistant.participantTable":
      "Availability status and working hours by attendee",
    "calendar.schedulingAssistant.participant": "Attendee",
    "calendar.schedulingAssistant.role": "Role",
    "calendar.schedulingAssistant.availability": "Availability",
    "calendar.schedulingAssistant.workingHours": "Working hours",
    "calendar.schedulingAssistant.status.free": "Free",
    "calendar.schedulingAssistant.status.tentative": "Tentative",
    "calendar.schedulingAssistant.status.unknown": "Unknown",
    "calendar.schedulingAssistant.status.busy": "Busy",
    "calendar.schedulingAssistant.status.outOfOffice": "Out of office",
    "calendar.schedulingAssistant.statusCount": "{status}: {count}",
    "calendar.schedulingAssistant.noBlockingIntervals":
      "Free · no blocking intervals",
    "calendar.schedulingAssistant.workingIntervalCount":
      "{count} working-hours intervals",
    "calendar.schedulingAssistant.noWorkingIntervals":
      "No working hours in this search range",
    "calendar.schedulingAssistant.emptyTitle": "No valid times found",
    "calendar.schedulingAssistant.emptyDescription":
      "Try a wider search range or a different time step.",
    "calendar.schedulingAssistant.suggestionTable": "Suggested times",
    "calendar.schedulingAssistant.primaryTime": "Primary time",
    "calendar.schedulingAssistant.secondaryTime": "Secondary time",
    "calendar.schedulingAssistant.reasons": "Conflicts and reasons",
    "calendar.schedulingAssistant.actions": "Actions",
    "calendar.schedulingAssistant.noConflicts": "No conflicts detected",
    "calendar.schedulingAssistant.reason.requiredBusy":
      "Required busy: {count}",
    "calendar.schedulingAssistant.reason.requiredOutOfOffice":
      "Required out of office: {count}",
    "calendar.schedulingAssistant.reason.requiredOutsideWorking":
      "Required outside working hours: {count}",
    "calendar.schedulingAssistant.reason.requiredTentative":
      "Required tentative: {count}",
    "calendar.schedulingAssistant.reason.requiredUnknown":
      "Required unknown: {count}",
    "calendar.schedulingAssistant.reason.optionalBusy":
      "Optional busy: {count}",
    "calendar.schedulingAssistant.reason.optionalOutOfOffice":
      "Optional out of office: {count}",
    "calendar.schedulingAssistant.reason.optionalOutsideWorking":
      "Optional outside working hours: {count}",
    "calendar.schedulingAssistant.reason.optionalTentative":
      "Optional tentative: {count}",
    "calendar.schedulingAssistant.reason.optionalUnknown":
      "Optional unknown: {count}",
    "calendar.schedulingAssistant.useTime": "Use this time",
    "app.loading": "Opening your learning workspace…",
    "app.loadingPage": "Loading page…",
    "app.loadingSlow":
      "This is taking longer than usual. You can reload the page.",
    "brand.product": "TutorHub",
    "brand.version": "V2",
    "nav.home": "Overview",
    "nav.classrooms": "Classrooms",
    "nav.calendar": "Calendar",
    "calendar.kicker": "Learning workspace",
    "calendar.title": "Calendar",
    "calendar.description":
      "Follow learning sessions in your timezone and filter quickly by class.",
    "calendar.today": "Today",
    "calendar.previous": "Previous range",
    "calendar.next": "Next range",
    "calendar.settings": "Display preferences",
    "calendar.availabilityPolls.action": "Availability polls",
    "calendar.workingSchedule.action": "Working hours",
    "calendar.workingSchedule.title": "Working hours and exceptions",
    "calendar.workingSchedule.description":
      "Set the intervals when you are normally available. Scheduling Assistant uses status-only data without exposing private calendar details.",
    "calendar.workingSchedule.close": "Close working-hours settings",
    "calendar.workingSchedule.loading": "Loading working hours...",
    "calendar.workingSchedule.loadError":
      "Your working hours could not be loaded.",
    "calendar.workingSchedule.timezone": "Working-hours timezone",
    "calendar.workingSchedule.weekly": "Weekly working schedule",
    "calendar.workingSchedule.weeklyHint":
      "Each day can contain up to eight non-overlapping intervals.",
    "calendar.workingSchedule.closed": "Not working",
    "calendar.workingSchedule.starts": "Starts",
    "calendar.workingSchedule.ends": "Ends",
    "calendar.workingSchedule.addInterval": "Add interval",
    "calendar.workingSchedule.remove": "Remove",
    "calendar.workingSchedule.removeInterval": "Remove {day} interval",
    "calendar.workingSchedule.exceptions": "Date exceptions",
    "calendar.workingSchedule.exceptionsHint":
      "Mark holidays, out-of-office days, or special working hours.",
    "calendar.workingSchedule.addException": "Add exception",
    "calendar.workingSchedule.removeException": "Remove date exception",
    "calendar.workingSchedule.date": "Date",
    "calendar.workingSchedule.kind": "Exception type",
    "calendar.workingSchedule.kind.holiday": "Holiday",
    "calendar.workingSchedule.kind.outOfOffice": "Out of office",
    "calendar.workingSchedule.kind.specialHours": "Special hours",
    "calendar.workingSchedule.validation":
      "Check the timezone, dates, time order, and overlapping intervals.",
    "calendar.workingSchedule.conflict":
      "Working hours changed elsewhere. Reload before saving.",
    "calendar.workingSchedule.saveError":
      "Working hours could not be saved. Try again.",
    "calendar.workingSchedule.saved": "Working hours saved.",
    "calendar.workingSchedule.save": "Save working hours",
    "calendar.workingSchedule.saving": "Saving...",
    "calendar.workingSchedule.weekday.monday": "Monday",
    "calendar.workingSchedule.weekday.tuesday": "Tuesday",
    "calendar.workingSchedule.weekday.wednesday": "Wednesday",
    "calendar.workingSchedule.weekday.thursday": "Thursday",
    "calendar.workingSchedule.weekday.friday": "Friday",
    "calendar.workingSchedule.weekday.saturday": "Saturday",
    "calendar.workingSchedule.weekday.sunday": "Sunday",
    "calendar.createSession": "New session",
    "calendar.editSession": "Edit session",
    "calendar.openSessionDetails": "View details",
    "calendar.sessionDetailDescription":
      "Session information from your current calendar.",
    "calendar.sessionDetailTime": "Time",
    "calendar.sessionDetailTimezone": "Timezone: {timezone}",
    "calendar.sessionDetailClass": "Class",
    "calendar.sessionDetailStatus": "Status",
    "calendar.closeSessionDetails": "Close session details",
    "calendar.classLabel": "Class",
    "calendar.loadingClasses": "Loading classes you can schedule",
    "calendar.loadMoreClasses": "Load more classes",
    "calendar.classesErrorTitle": "Could not load classes",
    "calendar.classesErrorDescription":
      "Try again before creating a session from the calendar.",
    "calendar.noSchedulableClassTitle": "No schedulable classes",
    "calendar.noSchedulableClassDescription":
      "You need scheduling access in at least one active class.",
    "calendar.loadingSession": "Loading session details",
    "calendar.sessionErrorTitle": "Could not open session",
    "calendar.sessionErrorDescription":
      "Session details could not be loaded. Try again.",
    "calendar.viewLabel": "Calendar view",
    "calendar.view.day": "Day",
    "calendar.view.work_week": "Work week",
    "calendar.view.week": "Week",
    "calendar.view.month": "Month",
    "calendar.view.agenda": "Agenda",
    "calendar.sidebarLabel": "Calendar navigation and filters",
    "calendar.miniMonthLabel": "Mini month calendar",
    "calendar.searchLabel": "Search calendar",
    "calendar.searchPlaceholder": "Session or class name",
    "calendar.applySearch": "Search",
    "calendar.filterType": "Calendar type",
    "calendar.filterClass": "Class",
    "calendar.filterStatus": "Status",
    "calendar.filter.class_session": "Class session",
    "calendar.filter.scheduled": "Scheduled",
    "calendar.filter.cancelled": "Cancelled",
    "calendar.clearFilters": "Clear filters",
    "calendar.noClassFilters":
      "Classes appear after the selected range contains sessions.",
    "calendar.loading": "Loading calendar",
    "calendar.emptyTitle": "Nothing scheduled in this range",
    "calendar.emptyDescription":
      "Scheduled learning sessions will appear here.",
    "calendar.filteredEmptyTitle": "No matching calendar items",
    "calendar.filteredEmptyDescription":
      "Change the search term, class or status filters.",
    "calendar.errorTitle": "Calendar could not be loaded",
    "calendar.errorDescription":
      "The calendar service is temporarily unavailable. Previously loaded data stays visible.",
    "calendar.forbiddenTitle": "Calendar is unavailable",
    "calendar.forbiddenDescription":
      "The current session cannot view this workspace calendar.",
    "calendar.offlineTitle": "Calendar is offline",
    "calendar.offlineDescription":
      "Reconnect to load fresh data. Cached calendar data may still be shown.",
    "calendar.offlineCached":
      "You are offline; the calendar below is cached and may be out of date.",
    "calendar.degraded":
      "Calendar refresh failed; the most recent data is still displayed.",
    "calendar.retry": "Try again",
    "calendar.loadMore": "Load more calendar items",
    "calendar.loadingMore": "Loading more...",
    "calendar.loadMoreError": "The next calendar page could not be loaded.",
    "calendar.fallbackTitle": "Accessible agenda view",
    "calendar.fallbackDescription":
      "Showing an accessible agenda with the complete content for the selected range.",
    "calendar.keyboardAlternative": "Open keyboard-friendly agenda",
    "calendar.undoAvailable": "Time change saved.",
    "calendar.undo": "Undo",
    "calendar.agendaTitle": "Agenda",
    "calendar.agendaCount": "Showing {count} calendar items",
    "calendar.sessionType": "Class session",
    "calendar.classFallback": "Class",
    "calendar.viewerTimezone": "Your timezone: {timezone}",
    "calendar.secondaryTimezone": "Secondary {timezone}: {time}",
    "calendar.openClass": "Open class",
    "calendar.manageInClass": "Manage in class",
    "calendar.editInClass": "Edit in class",
    "calendar.cancelInClass": "Manage cancellation in class",
    "calendar.status.scheduled": "Scheduled",
    "calendar.status.cancelled": "Cancelled",
    "calendar.status.other": "{status}",
    "calendar.preferencesTitle": "Calendar display preferences",
    "calendar.preferencesDescription":
      "These choices are saved for you in the current workspace.",
    "calendar.viewerTimezoneLabel": "Display timezone",
    "calendar.localeLabel": "Formatting locale",
    "calendar.timeFormatLabel": "Time format",
    "calendar.timeFormat12": "12-hour",
    "calendar.timeFormat24": "24-hour",
    "calendar.weekStartLabel": "Week starts on",
    "calendar.weekStartMonday": "Monday",
    "calendar.weekStartSunday": "Sunday",
    "calendar.defaultViewLabel": "Default view",
    "calendar.densityLabel": "Display density",
    "calendar.densityComfortable": "Comfortable",
    "calendar.densityCompact": "Compact",
    "calendar.timeScaleLabel": "Time scale",
    "calendar.timeScaleMinutes": "{count} minutes",
    "calendar.secondaryTimezoneLabel": "Secondary timezone",
    "calendar.secondaryTimezoneHint":
      "Leave blank when you only need one timezone.",
    "calendar.timezoneInvalid": "Enter a valid IANA timezone name.",
    "calendar.preferencesSave": "Save preferences",
    "calendar.preferencesSaving": "Saving...",
    "calendar.preferencesCancel": "Cancel",
    "calendar.preferencesSaved": "Display preferences saved.",
    "calendar.preferencesError": "Preferences could not be saved. Try again.",
    "calendar.preferencesConflict":
      "Preferences changed elsewhere. Reload before saving.",
    "calendar.preferencesReload": "Reload",
    "calendar.closePreferences": "Close calendar preferences",
    "nav.messages": "Messages",
    "nav.lavie": "Lavie AI",
    "conversations.kicker": "Communication workspace",
    "conversations.title": "Messages",
    "conversations.description":
      "Open direct and class conversations in the active workspace.",
    "conversations.createAction": "Start a conversation",
    "conversations.createDialogTitle": "Start a direct conversation",
    "conversations.createDialogDescription":
      "Enter the exact email of an active member in this workspace.",
    "conversations.targetEmailLabel": "Member email",
    "conversations.targetEmailHint":
      "TutorHub only connects members in the same workspace.",
    "conversations.targetEmailRequired": "Enter a member email.",
    "conversations.targetEmailInvalid": "Enter a valid email address.",
    "conversations.closeDialog": "Close conversation form",
    "conversations.cancel": "Cancel",
    "conversations.create": "Create conversation",
    "conversations.creating": "Creating...",
    "conversations.createError":
      "The conversation could not be started. The member may be unavailable or you may not have access.",
    "conversations.created": "Opened the {title} conversation.",
    "conversations.listTitle": "Conversations",
    "conversations.loading": "Loading conversations",
    "conversations.loadedCount": "{count} conversations loaded",
    "conversations.emptyTitle": "No conversations yet",
    "conversations.emptyDescription":
      "Start a direct conversation or open the conversation from a class page.",
    "conversations.refresh": "Refresh",
    "conversations.refreshing": "Refreshing...",
    "conversations.refreshError":
      "The list could not be refreshed. Previously loaded items are still available.",
    "conversations.loadMore": "Load more conversations",
    "conversations.loadingMore": "Loading more...",
    "conversations.loadMoreError":
      "The next page could not be loaded. The current list is still available.",
    "conversations.errorTitle": "Conversations unavailable",
    "conversations.errorDescription":
      "The conversation service is temporarily unavailable.",
    "conversations.forbiddenTitle": "Conversation area unavailable",
    "conversations.forbiddenDescription":
      "This session cannot view conversations in the active workspace.",
    "conversations.detailPromptTitle": "Choose a conversation",
    "conversations.detailPromptDescription":
      "Choose one from the list to view its details and members.",
    "conversations.welcomeTitle": "Welcome to {brand}!",
    "conversations.welcomeDescription":
      "Explore the tools that help you chat, teach and learn together in your online classes.",
    "conversations.welcomeHint":
      "Choose a conversation from the list on the left to start messaging.",
    "messagesWelcome.label": "TutorHub feature tour",
    "messagesWelcome.carousel": "carousel",
    "messagesWelcome.slide": "slide",
    "messagesWelcome.slideLabel": "{index} / {total}: {title}",
    "messagesWelcome.previous": "Previous slide",
    "messagesWelcome.next": "Next slide",
    "messagesWelcome.picker": "Choose a slide",
    "messagesWelcome.goTo": "Go to slide {index}: {title}",
    "messagesWelcome.pause": "Pause slideshow",
    "messagesWelcome.play": "Play slideshow",
    "messagesWelcome.chatTitle": "Class chat & direct messages",
    "messagesWelcome.chatBody":
      "Talk with the whole class in its **class channel**, or message **teachers and classmates** directly by email.",
    "messagesWelcome.roomTitle": "Online classrooms",
    "messagesWelcome.roomBody":
      "Learn live with **video, audio** and **screen sharing**, right in your browser.",
    "messagesWelcome.roomAction": "Go to classes",
    "messagesWelcome.whiteboardTitle": "Collaborative whiteboard",
    "messagesWelcome.whiteboardBody":
      "**Draw, annotate and solve problems** together in real time on the room's shared whiteboard.",
    "messagesWelcome.filesTitle": "Documents & PDF presenting",
    "messagesWelcome.filesBody":
      "Upload documents to a room, **present PDFs** to the class and **annotate** every page.",
    "messagesWelcome.calendarTitle": "Schedule & reminders",
    "messagesWelcome.calendarBody":
      "See **every class session** in one calendar and get a **reminder** before class starts.",
    "messagesWelcome.calendarAction": "Open calendar",
    "messagesWelcome.codeTitle": "Code together in class",
    "messagesWelcome.codeBody":
      "Write and **run** Python, JavaScript, SQL… code right inside the room, with nothing to install.",
    "messagesWelcome.classesAction": "Open classes",
    "conversations.detailLoading": "Loading conversation",
    "conversations.detailErrorTitle": "Conversation unavailable",
    "conversations.detailErrorDescription":
      "The conversation details could not be loaded. Try again.",
    "conversations.notFoundTitle": "Conversation unavailable",
    "conversations.notFoundDescription":
      "The conversation does not exist or this session no longer has access.",
    "conversations.directKind": "Direct",
    "conversations.classKind": "Class",
    "conversations.roomKind": "Room",
    "conversations.updatedLabel": "Last updated",
    "conversations.readOnly": "Read only",
    "conversations.ready": "Active",
    "conversations.readOnlyDescription":
      "History remains available, but this session cannot post new messages.",
    "conversations.corePlaceholderTitle": "Conversation ready",
    "conversations.corePlaceholderDescription":
      "Persistent messages will be added in the next delivery step.",
    "conversations.messagesTitle": "Message history",
    "conversations.unreadBadge": "{count} unread",
    "conversations.unseenReactionLine":
      "{name} reacted {reaction} to your message",
    "conversations.unseenReactionLineMany":
      "New reactions on {count} of your messages, latest: {name} reacted {reaction}",
    "conversations.unseenReactionSomeone": "Someone",
    "conversations.messagesRefresh": "Refresh messages",
    "conversations.messagesRefreshing": "Refreshing messages...",
    "conversations.messagesLoading": "Loading message history",
    "conversations.messagesForbiddenTitle": "Messages unavailable",
    "conversations.messagesForbiddenDescription":
      "This session can no longer read this history.",
    "conversations.messagesUnavailableTitle": "History unavailable",
    "conversations.messagesUnavailableDescription":
      "The conversation does not exist or you no longer have access.",
    "conversations.messagesErrorTitle": "Messages unavailable",
    "conversations.messagesErrorDescription":
      "Check the connection, then retry loading the history.",
    "conversations.messagesRefreshError":
      "Messages could not be refreshed. Loaded history is still available.",
    "conversations.messagesEmptyTitle": "No messages yet",
    "conversations.messagesEmptyDescription":
      "The first committed message will appear here.",
    "conversations.messagesLoadOlder": "Load older messages",
    "conversations.messagesLoadingOlder": "Loading older messages...",
    "conversations.messagesOlderError":
      "Older history could not be loaded. Try again.",
    "conversations.messagesHistoryLabel": "Persistent message history",
    "conversations.messageDeleted": "This message was unsent.",
    "conversations.messageModerated": "Message removed by teacher",
    "conversations.messageEdited": "Edited",
    "conversations.markReadError":
      "Your read marker could not be updated. Try again.",
    "conversations.composerLabel": "New message",
    "conversations.composerPlaceholder": "Write a message",
    "conversations.composerHint": "Press Ctrl+Enter or Command+Enter to send.",
    "conversations.messageRequired": "Enter a message.",
    "conversations.messageTooLong":
      "Messages are limited to 4,000 characters and 16 KiB after normalization.",
    "conversations.messageSent": "Message saved.",
    "conversations.messageSending": "Sending...",
    "conversations.messageRetry": "Retry send",
    "conversations.messageSend": "Send message",
    "conversations.messageSendForbidden":
      "You can no longer post in this conversation.",
    "conversations.messageSendUnavailable":
      "The conversation is no longer available.",
    "conversations.messageSendConflict":
      "The conversation changed. Refresh it, then retry.",
    "conversations.messageSendRateLimited":
      "Messages are being sent too quickly. Wait, then retry.",
    "conversations.messageSendError":
      "The message could not be saved. You can retry the same content safely.",
    "conversations.classActionTitle": "Class conversation",
    "conversations.classActionDescription":
      "Open the conversation governed by current class membership.",
    "conversations.classActionButton": "Open class conversation",
    "conversations.classActionOpening": "Opening...",
    "conversations.classActionError":
      "The class conversation could not be opened. Try again.",
    "conversations.classActionConcealed":
      "The class conversation is unavailable or you no longer have access.",
    "conversations.headerDescription":
      "Direct chats, class conversations and room chats in the current workspace.",
    "conversations.searchLabel": "Search conversations",
    "conversations.searchPlaceholder": "Search",
    "conversations.searchClear": "Clear search",
    "conversations.shortcutsTitle": "Shortcuts",
    "conversations.shortcutDirect": "Message a member by email",
    "conversations.shortcutDirectHint":
      "Open a private chat with a workspace member",
    "conversations.shortcutClasses": "Find or join a class",
    "conversations.shortcutClassesHint":
      "Open Classes to find a class or enter an invite code",
    "conversations.filtersLabel": "Filter conversations",
    "conversations.filterAll": "All",
    "conversations.filterUnread": "Unread",
    "conversations.filterClass": "Classes",
    "conversations.filterDirect": "Direct",
    "conversations.filterRoom": "Live rooms",
    "conversations.filterCategory": "Category",
    "conversations.filterCategoryActive": "Category: {category}",
    "conversations.favoritesSection": "Favorites",
    "conversations.chatsSection": "Chats",
    "conversations.pin": "Pin {title}",
    "conversations.unpin": "Unpin {title}",
    "conversations.pinCurrent": "Pin conversation",
    "conversations.unpinCurrent": "Unpin conversation",
    "conversations.rowOptions": "Options for {title}",
    "conversations.rowOptionsTooltip": "More",
    "conversations.menuPin": "Pin conversation",
    "conversations.menuUnpin": "Unpin conversation",
    "conversations.menuMarkRead": "Mark as read",
    "conversations.menuMarkUnread": "Mark as unread",
    "conversations.menuMute": "Mute notifications",
    "conversations.menuUnmute": "Unmute notifications",
    "conversations.mute1h": "For 1 hour",
    "conversations.mute4h": "For 4 hours",
    "conversations.mute8am": "Until 8:00 AM",
    "conversations.muteForever": "Until I turn it back on",
    "conversations.menuDelete": "Delete conversation",
    "conversations.deleteTitle": "Delete this conversation?",
    "conversations.deleteDescription":
      "The current chat history with “{title}” will be deleted on your side only. Other members keep their messages. When a new message arrives, the conversation comes back starting from it.",
    "conversations.deleteConfirm": "Delete",
    "conversations.statusPinned": "Pinned",
    "conversations.statusMuted": "Muted",
    "conversations.statusMarkedUnread": "Marked as unread",
    "conversations.pinnedFeedback": "Pinned {title}.",
    "conversations.unpinnedFeedback": "Unpinned {title}.",
    "conversations.markedReadFeedback": "Marked {title} as read.",
    "conversations.markedUnreadFeedback": "Marked {title} as unread.",
    "conversations.mutedFeedback": "Muted {title}.",
    "conversations.unmutedFeedback": "Unmuted {title}.",
    "conversations.deletedFeedback": "Deleted the conversation {title}.",
    "conversations.rowReadError": "Couldn't mark {title} as read. Try again.",
    "conversations.noMatchTitle": "No matching conversations",
    "conversations.noMatchDescription":
      "Try another keyword or the All filter.",
    "conversations.matchCount": "{count} matching conversations",
    "conversations.youPrefix": "You",
    "conversations.attachmentPreview": "Sent an attachment",
    "conversations.backToList": "Messages",
    "conversations.openClass": "Open class",
    "conversations.openRoom": "Join room",
    "conversations.openMaterials": "Class materials",
    "conversations.chatTab": "Chat",
    "conversations.detailNavLabel": "Conversation navigation",
    "conversations.messagesSearchOpen": "Search in conversation",
    "conversations.messagesSearchLabel": "Search loaded messages",
    "conversations.messagesSearchClose": "Close message search",
    "conversations.messagesSearchCount": "{count} matching messages",
    // MSG-INFO-PANEL-01: conversation info panel (Telegram-style).
    "conversationInfo.toggle": "Conversation info",
    "conversationInfo.title": "Conversation info",
    "conversationInfo.close": "Close conversation info",
    "conversationInfo.cancelSelect": "Cancel photo selection",
    "conversationInfo.selectedCount": "{count} selected",
    "conversationInfo.moreOptions": "Conversation options",
    "conversationInfo.menuSelect": "Select photos",
    "conversationInfo.menuSearch": "Search in conversation",
    "conversationInfo.kindDirect": "Direct chat",
    "conversationInfo.kindClass": "Class group",
    "conversationInfo.kindRoom": "Online room",
    "conversationInfo.classStatusActive": "Active",
    "conversationInfo.classStatusDraft": "Draft",
    "conversationInfo.classStatusArchived": "Archived",
    "conversationInfo.roomStatusScheduled": "Scheduled",
    "conversationInfo.roomStatusOpen": "Open",
    "conversationInfo.roomStatusEnded": "Ended",
    "conversationInfo.roomStatusCancelled": "Cancelled",
    "conversationInfo.actionsLabel": "Quick actions",
    "conversationInfo.actionMute": "Mute",
    "conversationInfo.actionUnmute": "Unmute",
    "conversationInfo.actionPin": "Pin",
    "conversationInfo.actionUnpin": "Unpin",
    "conversationInfo.actionSearch": "Search",
    "conversationInfo.actionClass": "Class",
    "conversationInfo.actionRoom": "Join",
    "conversationInfo.detailsLabel": "Conversation details",
    "conversationInfo.rowMembers": "Members",
    "conversationInfo.rowCreated": "Conversation started",
    "conversationInfo.rowClassStatus": "Class status",
    "conversationInfo.rowRoomStatus": "Room status",
    "conversationInfo.rowSessions": "Session schedule",
    "conversationInfo.rowMaterials": "Class materials",
    "conversationInfo.rowClassMembers": "Class members",
    "conversationInfo.rowOpensInClass": "Opens on the class page",
    "conversationInfo.rowJoinRoom": "Join the room",
    "conversationInfo.rowJoinRoomHint": "The room is open",
    "conversationInfo.rowAccess": "Your access",
    "conversationInfo.accessReadOnly": "Read only",
    "conversationInfo.accessCanPost": "Can send messages",
    "conversationInfo.deleteHint": "Only deletes the history on your side",
    "conversationInfo.tabsLabel": "Shared content",
    "conversationInfo.tabMedia": "Photos",
    "conversationInfo.tabFiles": "Files",
    "conversationInfo.tabLinks": "Links",
    "conversationInfo.loading": "Loading shared content",
    "conversationInfo.emptyMediaTitle": "No photos yet",
    "conversationInfo.emptyMediaHint":
      "Photos shared in this conversation appear here.",
    "conversationInfo.emptyFilesTitle": "No files yet",
    "conversationInfo.emptyFilesHint":
      "Files shared in this conversation appear here.",
    "conversationInfo.emptyLinksTitle": "No links yet",
    "conversationInfo.emptyLinksHint":
      "Links shared in this conversation appear here.",
    "conversationInfo.emptyMoreHint":
      "Nothing in the loaded messages yet. Load older messages to keep looking.",
    "conversationInfo.errorTitle": "Couldn't load shared content",
    "conversationInfo.errorHint": "Check your connection and try again.",
    "conversationInfo.requestID": "Request ID: {id}",
    "conversationInfo.forbiddenTitle": "You can't view this content",
    "conversationInfo.forbiddenHint":
      "Your access to this conversation changed or it no longer exists.",
    "conversationInfo.loadMore": "Load more",
    "conversationInfo.loadingMore": "Loading more…",
    "conversationInfo.loadMoreFailed": "Couldn't load more. Try again.",
    "conversationInfo.loadedHint":
      "Showing content from the messages loaded so far.",
    "conversationInfo.openPhoto": "Open photo {name}",
    "conversationInfo.selectPhoto": "Select photo {name}",
    "conversationInfo.retryPhoto": "Couldn't load photo {name}. Try again",
    "conversationInfo.photoError": "Couldn't load the photo",
    "conversationInfo.photoLoading": "Loading photo",
    "conversationInfo.fileShowInChat": "Show {name} in the chat",
    "conversationInfo.linkShowInChat": "Show the {host} link in the chat",
    "conversationInfo.opensInNewTab": "(opens in a new tab)",
    "conversationInfo.download": "Download",
    "conversationInfo.downloadFile": "Download {name}",
    "conversationInfo.downloadFailed": "Couldn't download the file. Try again.",
    "conversationInfo.downloadedCount": "Downloaded {count} photo(s)",
    "conversationInfo.dismiss": "Dismiss notice",
    "conversationInfo.selectionToolbar": "Selected photo actions",
    "conversationInfo.showInChat": "Show in chat",
    "conversationInfo.showInChatShort": "Show in chat",
    "conversationInfo.cancel": "Cancel",
    "conversationInfo.you": "You",
    "conversationInfo.viewerTitle": "Photo viewer: {name}",
    "conversationInfo.viewerCounter": "{index} / {total}",
    "conversationInfo.viewerPrevious": "Previous photo",
    "conversationInfo.viewerNext": "Next photo",
    "conversationInfo.viewerClose": "Close photo viewer",
    "conversationInfo.viewerFilmstrip": "Photos in this conversation",
    "conversationInfo.viewerShowPhoto": "Show photo {index}",
    "conversations.messagesSearchEmpty": "No loaded message matches.",
    "conversations.today": "Today",
    "conversations.yesterday": "Yesterday",
    "conversations.messageActions": "Actions for the message from {name}",
    "conversations.reply": "Reply",
    "conversations.copy": "Copy",
    "conversations.copied": "Message copied.",
    "conversations.copyError":
      "Could not copy. Select the text and copy it manually.",
    "conversations.editCancel": "Cancel",
    "conversations.editConflict":
      "The message changed elsewhere. Refresh and try again.",
    "conversations.recall": "Unsend",
    "conversations.recallConfirm": "Unsend this message for everyone?",
    "conversations.recalling": "Unsending...",
    "conversations.recallError": "The message could not be unsent. Try again.",
    "conversations.recallWindowExpired":
      "Messages can only be unsent within 24 hours of sending.",
    "conversations.moderateRemove": "Remove message",
    "conversations.moderateConfirm": "Remove this message for everyone?",
    "conversations.moderating": "Removing...",
    "conversations.moderateError":
      "The message could not be removed. Try again.",
    "conversations.moderationForbidden":
      "Only teachers of this conversation can remove other members' messages.",
    "conversations.replyTargetUnavailable":
      "The original message was unsent or removed. Send again without replying.",
    "conversations.replyingTo": "Replying to {name}",
    "conversations.replyCancel": "Cancel reply",
    "conversations.quotePrefix": "Quote",
    "conversations.replyQuoteOpen": "View original from {name}: {excerpt}",
    "conversations.replyRecalled": "This message was unsent.",
    "conversations.replyModerated": "Message removed by teacher",
    "conversations.replyHiddenForYou": "You deleted this message for yourself",
    "conversations.replyAttachment": "Attachment",
    "conversations.contextViewing": "Viewing earlier messages",
    "conversations.contextLoading": "Loading earlier conversation…",
    "conversations.contextBack": "Back to latest",
    "conversations.lastMessageSticker": "[Sticker]",
    "conversations.lastMessageContactCard": "[Contact]",
    "conversations.lastMessageInstantClass": "[Instant class]",
    "conversations.lastMessagePoll": "[Poll]",
    "conversations.lastMessageLavieShare": "[Lavie AI]",
    "conversations.lavieShareEyebrow": "Lavie AI",
    "conversations.lavieShareLabel": "Shared from Lavie AI: {title}",
    "conversations.lavieShareKindTurn": "Q&A",
    "conversations.lavieShareKindArtifact": "Artifact · {type} v{version}",
    "conversations.lavieShareNote": "Note",
    "conversations.lavieShareOpenTurn": "View Q&A",
    "conversations.lavieShareOpenSimulation": "Open simulation",
    "conversations.lavieShareOpenQuiz": "Take the quiz",
    "conversations.lavieShareOpenArtifact": "View artifact",
    "conversations.lavieShareLoading": "Opening Lavie content…",
    "conversations.attachmentsLabel": "Attachments",
    "conversations.attachmentOpen": "Open {name}",
    "conversations.attachmentError":
      "The attachment could not be opened. Try again.",
    "conversations.mention": "Mention a member",
    "chatFormat.toggle": "Format text",
    "chatFormat.toolbar": "Text formatting",
    "chatFormat.withShortcut": "{label} ({shortcut})",
    "chatFormat.undo": "Undo",
    "chatFormat.redo": "Redo",
    "chatFormat.size": "Text size",
    "chatFormat.sizeSmall": "Small",
    "chatFormat.sizeNormal": "Normal",
    "chatFormat.sizeLarge": "Large",
    "chatFormat.sizeHuge": "Huge",
    "chatFormat.bold": "Bold",
    "chatFormat.italic": "Italic",
    "chatFormat.underline": "Underline",
    "chatFormat.strike": "Strikethrough",
    "chatFormat.color": "Text color",
    "chatFormat.colorDefault": "Default",
    "chatFormat.colorRed": "Red",
    "chatFormat.colorOrange": "Orange",
    "chatFormat.colorGreen": "Green",
    "chatFormat.colorBlue": "Blue",
    "chatFormat.colorPurple": "Purple",
    "chatFormat.colorGray": "Gray",
    "chatFormat.align": "Align",
    "chatFormat.alignLeft": "Align left",
    "chatFormat.alignCenter": "Align center",
    "chatFormat.alignRight": "Align right",
    "chatFormat.numbered": "Numbered list",
    "chatFormat.bulleted": "Bulleted list",
    "chatFormat.clear": "Remove formatting",
    "chatFormat.codeBlock": "Code block",
    "chatFormat.codeLanguage": "Code language: {language}",
    "chatFormat.codeOptions": "Code block options",
    "chatFormat.codeToText": "Convert to plain text",
    "chatFormat.codeRemove": "Remove code block",
    "chatFormat.codeInput": "{language} code",
    "chatFormat.codeHint":
      "In a code block: Enter starts a new line, {send} sends, Esc or Enter on the empty last line leaves the block.",
    "chatFormat.codeCardLabel": "{language} code block, {count} lines",
    "chatFormat.codeCopy": "Copy",
    "chatFormat.codeCopied": "Copied",
    "chatFormat.codeCopyFailed": "Couldn't copy",
    "conversations.mentionEmpty": "No members to mention yet",
    "chatActions.reactQuick": "React with {reaction}",
    "chatActions.reactHint":
      "Hover, press and hold, or press Arrow Up to pick another reaction.",
    "chatActions.reactionPicker": "Choose a reaction",
    "chatActions.reactionRemove": "Remove reaction",
    "chatActions.reactionLike": "Like",
    "chatActions.reactionLove": "Love",
    "chatActions.reactionHaha": "Haha",
    "chatActions.reactionWow": "Wow",
    "chatActions.reactionSad": "Sad",
    "chatActions.reactionAngry": "Angry",
    "chatActions.reactionSummaryOpen":
      "{count} reactions {emojis}. See who reacted",
    "chatActions.reacted": "Reacted with {reaction}.",
    "chatActions.reactionCount": "{count} reactions {emojis}",
    "chatActions.reactionRemoved": "Reaction removed.",
    "chatActions.reactionDetailsTitle": "Reactions",
    "chatActions.reactionDetailsDescription":
      "People who reacted to {name}'s message.",
    "chatActions.reactionTabAll": "All, {count} reactions",
    "chatActions.reactionTabAllShort": "All",
    "chatActions.reactionItem": "{reaction} {count}",
    "chatActions.reactionYou": "You",
    "chatActions.reactionSomeone": "Member",
    "chatActions.reactionRemoveMine": "Remove your reactions",
    "chatActions.reactionFormerMember": "Former member",
    "chatActions.reactionListLoading": "Loading reactions…",
    "chatActions.reactionListEmpty": "No one has reacted with this yet.",
    "chatActions.reactionListError": "Couldn't load the reactions.",
    "chatActions.reactionListForbidden":
      "You can no longer see the reactions on this message.",
    "chatActions.reactionListRetry": "Try again",
    "chatActions.reactionListMore": "Show more",
    "chatActions.reactionMessageGone":
      "This message was recalled; its reactions are gone.",
    "chatActions.reactionCapReached": "Reached the maximum of 99 taps",
    "chatActions.reactionFailed":
      "Couldn't save your reaction. Please try again.",
    "chatActions.reactionRateLimited":
      "You're reacting too fast. Please try again in a moment.",
    "chatActions.reactionUnavailable":
      "This message was recalled, so it can't take reactions.",
    "chatActions.reactionReadOnly":
      "This conversation is read-only, so reactions are off.",
    "chatActions.more": "More",
    "chatActions.forward": "Forward",
    "chatActions.forwardTitle": "Forward",
    "chatActions.forwardDescription":
      "Choose conversations to send a copy of this message to.",
    "chatActions.forwardClose": "Close",
    "chatActions.forwardDone": "Done",
    "chatActions.forwardPreviewLabel": "Message from {name}",
    "chatActions.forwardSearch": "Search conversations",
    "chatActions.forwardRecent": "Recent",
    "chatActions.forwardSend": "Send",
    "chatActions.forwardSending": "Sending",
    "chatActions.forwardSent": "Sent",
    "chatActions.forwardRetry": "Retry",
    "chatActions.forwardSendLabel": "Send to {title}",
    "chatActions.forwardSendingLabel": "Sending to {title}",
    "chatActions.forwardSentLabel": "Sent to {title}",
    "chatActions.forwardRetryLabel": "Retry sending to {title}",
    "chatActions.forwardSendingTo": "Forwarding to {title}.",
    "chatActions.forwardSentTo": "Forwarded to {title}.",
    "chatActions.forwardFailedTo": "Could not forward to {title}. {error}",
    "chatActions.forwardNoFiles": "Files can't be sent to this conversation",
    "chatActions.forwardLoading": "Loading conversations.",
    "chatActions.forwardEmpty": "No conversations you can send to yet.",
    "chatActions.forwardNoMatch": "No matching conversations.",
    "chatActions.forwardListError": "Could not load your conversations.",
    "chatActions.forwardListForbidden":
      "You don't have permission to see your conversations.",
    "chatActions.forwardMore": "Show more conversations",
    "chatActions.forwardErrorGeneric": "Could not forward. Try again.",
    "chatActions.forwardErrorForbidden": "You can't send to this conversation.",
    "chatActions.forwardErrorUnavailable":
      "This content can no longer be forwarded here.",
    "chatActions.forwardErrorFeatureOff":
      "This feature is turned off in that conversation.",
    "chatActions.forwardErrorRateLimited":
      "You're sending too fast. Wait a moment and try again.",
    "chatActions.askLavie": "Ask Lavie AI",
    "chatActions.copy": "Copy message",
    "chatActions.pin": "Pin message",
    "chatActions.unpin": "Unpin message",
    "chatActions.star": "Star message",
    "chatActions.unstar": "Unstar message",
    "chatActions.selectMany": "Select messages",
    "chatActions.details": "View details",
    "chatActions.deleteForMe": "Delete for me",
    "chatActions.pinned": "Message pinned.",
    "chatActions.unpinned": "Message unpinned.",
    "chatActions.starred": "Message starred.",
    "chatActions.unstarred": "Message unstarred.",
    "chatActions.starredLabel": "Starred",
    "chatActions.hiddenNotice": "Deleted for you: {count} message(s).",
    "chatActions.undo": "Undo",
    "chatActions.undone": "Messages restored.",
    "chatActions.dismiss": "Dismiss notice",
    "chatActions.jumpUnavailable":
      "The original message is not loaded or is no longer in the conversation.",
    "chatActions.detailsTitle": "Message details",
    "chatActions.detailsDescription": "About {name}'s message.",
    "chatActions.detailsSender": "Sender",
    "chatActions.detailsSent": "Sent",
    "chatActions.detailsEdited": "Edited",
    "chatActions.detailsType": "Content",
    "chatActions.detailsReaction": "Your reaction",
    "chatActions.detailsStatus": "Status",
    "chatActions.detailsNone": "None",
    "chatActions.detailsClose": "Close",
    "chatActions.typeText": "Text",
    "chatActions.typeQuote": "Reply with quote",
    "chatActions.typePoll": "Poll",
    "chatActions.typeContact": "Contact card",
    "chatActions.typeInstantClass": "Instant class",
    "chatActions.typeSticker": "Sticker",
    "chatActions.typeAttachments": "Attachments ({count})",
    "chatActions.statusPinned": "Pinned",
    "chatActions.statusStarred": "Starred",
    "chatActions.pinnedBanner": "Pinned messages",
    "chatActions.pinnedMessage": "Message",
    "chatActions.pinnedPoll": "Poll",
    "chatActions.pinnedJump": "Go to {name}'s pinned {kind}",
    "chatActions.pinnedMore": "+{count} pinned",
    "chatActions.pinnedMoreLabel": "Show {count} more pinned items",
    "chatActions.pinnedOptions": "Pinned message options",
    "chatActions.openBoard": "Board",
    "chatActions.boardTitle": "Board",
    "chatActions.boardDescription":
      "Shared pins and polls of this conversation, plus the messages you starred.",
    "chatActions.boardClose": "Back to the conversation",
    "chatActions.boardTabs": "Shared board filters",
    "chatActions.boardAll": "All",
    "chatActions.boardPinned": "Pinned",
    "chatActions.boardStarred": "Starred",
    "chatActions.boardPolls": "Polls",
    "chatActions.boardEmptyAll": "No pinned messages or polls yet.",
    "chatActions.boardEmptyPinned": "No pinned messages yet.",
    "chatActions.boardEmptyStarred": "No starred messages yet.",
    "chatActions.boardEmptyPolls": "No polls yet.",
    "chatActions.boardViewOriginal": "View original message",
    "chatActions.boardUnpin": "Unpin",
    "chatActions.boardUnstar": "Unstar",
    "chatActions.boardStarredError": "Couldn't load your starred messages.",
    "chatActions.boardMoreStarred": "Show more starred messages",
    "chatActions.starError": "Couldn't save the star. Try again.",
    "chatActions.hideError":
      "Couldn't delete the message for you. It is still shown; try again.",
    "chatActions.restoreError": "Couldn't restore the message. Try again.",
    "chatActions.marksRateLimited":
      "You're going a bit fast. Wait a moment and try again.",
    "chatActions.boardTime": "{date} at {time}",
    "chatActions.selectMessage": "Select {name}'s message: {excerpt}",
    "chatActions.selectionBar": "Selected message actions",
    "chatActions.selected": "Selected",
    "chatActions.selectedAnnounce": "{count} message(s) selected.",
    "chatActions.bulkCopy": "Copy",
    "chatActions.bulkStar": "Star",
    "chatActions.bulkRecall": "Unsend",
    "chatActions.bulkDelete": "Delete",
    "chatActions.bulkDeleteLabel": "Delete for me",
    "chatActions.bulkCancel": "Cancel",
    "chatActions.bulkCopied": "Copied {count} message(s).",
    "chatActions.bulkStarred": "Starred {count} message(s).",
    "chatActions.bulkRecallConfirm": "Unsend {count} message(s) for everyone?",
    "chatActions.bulkRecalled": "Unsent {count} message(s).",
    "chatActions.bulkRecallError":
      "Could not unsend {count} message(s). Try again.",
    "chatActions.scrollLatest": "Jump to the latest message",
    "chatActions.scrollLatestUnread":
      "Jump to the latest message, {count} unread",
    "chatActions.pollPrefix": "[Poll]",
    "chatActions.pollCreate": "Create poll",
    "chatActions.pollDialogDescription":
      "Everyone in the conversation sees this poll.",
    "chatActions.pollQuestion": "Poll question",
    "chatActions.pollQuestionPlaceholder": "Ask a question",
    "chatActions.pollCounter": "{count} of {max} characters",
    "chatActions.pollOptions": "Options",
    "chatActions.pollOption": "Option {index}",
    "chatActions.pollAddOption": "Add option",
    "chatActions.pollRemoveOption": "Remove option {index}",
    "chatActions.pollSettings": "Settings",
    "chatActions.pollMultiple": "Allow multiple answers",
    "chatActions.pollSingle": "One answer only",
    "chatActions.pollPinToTop": "Pin to the top of the chat",
    "chatActions.pollCancel": "Cancel",
    "chatActions.pollSubmitting": "Creating poll",
    "chatActions.pollCreated": "Poll created.",
    "chatActions.pollQuestionRequired": "Enter a poll question.",
    "chatActions.pollOptionsRequired":
      "Enter at least 2 different options without duplicates.",
    "chatActions.pollTooLong": "The poll text is too long.",
    "chatActions.pollVoters": "{count} voted",
    "chatActions.pollVote": "Vote",
    "chatActions.pollChangeVote": "Change vote",
    "chatActions.pollConfirm": "Submit vote",
    "chatActions.pollCancelVote": "Cancel",
    "chatActions.pollVoted": "Vote saved.",
    "chatActions.pollVoteWithdrawn": "Vote withdrawn.",
    "chatActions.pollOptionVotes": "{option}: {count} vote(s)",
    "chatActions.pollOptionMine": "your choice",
    "chatActions.pollVotesCount": "{count} vote(s)",
    "chatActions.pollNoVotes": "No votes yet.",
    "chatActions.pollVotedList": "Options with votes",
    "chatActions.pollCardLabel": "Poll: {question}",
    "chatActions.pollChooseLegend": "Choose answers for: {question}",
    "chatActions.pollHideVoters": "Hide voters",
    "chatActions.pollHideVotersNote":
      "No one, not even teachers, can see who chose what. This can't be changed after the poll is created.",
    "chatActions.pollHideResults": "Hide results until people vote",
    "chatActions.pollAllowMemberOptions": "Let members add options",
    "chatActions.pollDeadline": "Set a deadline",
    "chatActions.pollDeadlineChoices": "Poll deadline",
    "chatActions.pollDeadline15m": "15 minutes",
    "chatActions.pollDeadline1h": "1 hour",
    "chatActions.pollDeadline1d": "1 day",
    "chatActions.pollDeadline7d": "7 days",
    "chatActions.pollDeadlineCustom": "Pick a date and time",
    "chatActions.pollDeadlineCustomLabel": "Ends at",
    "chatActions.pollDeadlineRange": "Between 5 minutes and 30 days from now.",
    "chatActions.pollDeadlineTooSoon":
      "The deadline must be at least 5 minutes from now.",
    "chatActions.pollDeadlineTooLate":
      "The deadline can be at most 30 days away.",
    "chatActions.pollDeadlineInvalid": "Choose when the poll ends.",
    "chatActions.pollPinLimit":
      "There are already 10 pinned messages — unpin one and try again, or turn off Pin.",
    "chatActions.pollPinForbidden":
      "You can't pin here — turn off Pin and try again.",
    "chatActions.pollCreateForbidden":
      "You can't create polls in this conversation.",
    "chatActions.pollAnonymous": "Anonymous poll",
    "chatActions.pollModeratorsOnly": "Only teachers see who voted",
    "chatActions.pollClosed": "Closed",
    "chatActions.pollEndsIn": "Ends in {time}",
    "chatActions.pollRemainingDays": "{days}d {hours}h",
    "chatActions.pollRemainingHours": "{hours}h {minutes}m",
    "chatActions.pollRemainingClock": "{minutes}:{seconds}",
    "chatActions.pollResultsHidden": "Vote to see the results",
    "chatActions.pollWithdraw": "Withdraw vote",
    "chatActions.pollWithdrawHint": "Submit to withdraw your vote.",
    "chatActions.pollVoting": "Sending…",
    "chatActions.pollAddMemberOption": "Add an option",
    "chatActions.pollNewOption": "New option",
    "chatActions.pollAddOptionSubmit": "Add",
    "chatActions.pollAddingOption": "Adding…",
    "chatActions.pollOptionAdded": "Option added.",
    "chatActions.pollOptionDuplicate": "That option is already in the poll.",
    "chatActions.pollOptionLimit": "This poll already has 10 options.",
    "chatActions.pollOptionsLocked": "This poll doesn't take new options.",
    "chatActions.pollClose": "Close poll",
    "chatActions.pollCloseConfirm": "Close this poll? It can't be reopened.",
    "chatActions.pollClosing": "Closing…",
    "chatActions.pollClosedFeedback": "Poll closed.",
    "chatActions.pollCloseForbidden": "You can't close this poll.",
    "chatActions.pollClosedError": "This poll is closed.",
    "chatActions.pollVoteForbidden": "You can't vote here right now.",
    "chatActions.pollUnavailable":
      "This poll is no longer in the conversation.",
    "chatActions.pollRateLimited":
      "You're going too fast. Wait a moment and try again.",
    "chatActions.pollActionFailed": "That didn't work. Try again.",
    "chatActions.pollLegacyNote": "Old poll — no longer takes votes",
    "chatActions.pollVotersTitle": "Voters",
    "chatActions.pollVotersTabs": "Filter by option",
    "chatActions.pollVotersAll": "All",
    "chatActions.pollVotersTabAll": "All, {count} voters",
    "chatActions.pollVotersTabOption": "{option}, {count} vote(s)",
    "chatActions.pollVotersYou": "You",
    "chatActions.pollVotersFormer": "Former member",
    "chatActions.pollVotersChoices": "Chose: {options}",
    "chatActions.pollVotersLoading": "Loading voters…",
    "chatActions.pollVotersEmpty": "Nobody has chosen this yet.",
    "chatActions.pollVotersEmptyAll": "Nobody has voted yet.",
    "chatActions.pollVotersError": "Couldn't load the voters.",
    "chatActions.pollVotersForbidden": "You can't see who voted in this poll.",
    "chatActions.pollVotersRetry": "Try again",
    "chatActions.pollVotersMore": "Show more",
    "chatActions.pollVotersAnonymous":
      "Anonymous poll — no one, not even teachers, can see who chose what.",
    "chatActions.pollVotersModerators": "Only teachers can see who voted.",
    "chatActions.pollVotersVoteFirst": "Vote to see who chose what.",
    "chatActions.pollVotersCounts": "Votes per option",
    "chatActions.unpinFrom": "Unpin {name}'s message",
    "chatActions.pinLimitReached":
      "10 messages are already pinned — unpin one to pin another.",
    "chatActions.pinForbidden": "You can't pin messages here.",
    "chatActions.pinUnavailable": "This message can no longer be pinned.",
    "chatActions.pinFailed": "Couldn't pin the message. Try again.",
    "chatActions.unpinFailed": "Couldn't unpin. Try again.",
    "chatActions.boardSharedTitle": "Shared board",
    "chatActions.boardSharedNote": "Everyone in the chat sees this",
    "chatActions.boardPrivateTitle": "My stars",
    "chatActions.boardPrivateNote": "Only you see this",
    "chatActions.boardStarredToggle": "My stars, {count} message(s)",
    "chatActions.boardPinnedBy": "Pinned by {name}",
    "chatActions.boardLoading": "Loading…",
    "chatActions.boardSharedError": "Couldn't load the shared board.",
    "chatActions.boardForbidden":
      "You no longer have access to this part of the conversation.",
    "chatActions.boardRetry": "Try again",
    "chatActions.boardMorePolls": "Show more polls",
    "chatActions.boardMemberPins": "Allow students to pin messages",
    "chatActions.boardMemberPinsNote":
      "Members who can post in the class can pin and unpin",
    "chatActions.boardMemberPinsOn": "Students can now pin messages.",
    "chatActions.boardMemberPinsOff": "Students can no longer pin messages.",
    "chatActions.boardMemberPinsError":
      "Could not update who can pin. Try again.",
    "chatActions.boardMemberPinsForbidden":
      "You can't change this class setting.",
    "chatActions.boardMemberPinsReadOnly":
      "This class is archived, so this setting can't change.",
    "chatActions.bulkForward": "Forward",
    "chatActions.bulkForwardLimit":
      "You can forward up to {count} messages at a time",
    "chatActions.forwardBatchLabel": "Forward {count} messages",
    "chatActions.forwardBatchMore": "+{count} more messages",
    "chatActions.forwardSkipped":
      "Skipped {count} messages that can't be forwarded (polls, instant classes or cards that are gone).",
    "chatActions.forwardNote": "Accompanying note",
    "chatActions.forwardNotePlaceholder": "Add a note (optional)",
    "chatActions.forwardNoteCounter": "{count} of {max} characters",
    "chatActions.forwardProgress": "Sending {done} of {total}",
    "chatActions.forwardPartial": "{done} of {total} sent.",
    "chatActions.forwardSentManyTo": "Forwarded {count} messages to {title}.",
    "chatActions.pollRecreate": "Recreate poll",
    "chatActions.pollRecreateTitle": "Recreate poll",
    "chatActions.unseenReactionsJump":
      "See new reactions on {count} of your messages",
    "chatActions.unseenReactionsError":
      "Could not mark the reactions as seen. Try again.",
    "conversations.attach": "Attach a file or image",
    "conversations.attachUploading": "Uploading",
    "conversations.attachFailed": "Upload failed",
    "conversations.attachRemove": "Remove {name}",
    "conversations.attachRetry": "Retry uploading {name}",
    "conversations.attachTooMany": "A message can carry at most {count} files.",
    "conversations.attachTypeRejected": "{name} is not a supported format.",
    "conversations.attachSizeRejected": "{name} is larger than allowed.",
    "conversations.attachWaiting": "Wait for uploads to finish before sending.",
    "conversations.openMaterialsTool": "Open class materials",
    "conversations.sendFile": "Send file",
    "conversations.sendFromDevice": "Send from this device",
    "conversations.dropFiles": "Drop files here to attach them",
    "conversations.screenshot": "Screenshot ({shortcut})",
    "conversations.screenshotNow": "Take screenshot",
    "conversations.screenshotNowHint":
      "Pick the screen, window or tab to capture",
    "conversations.screenshotDelayed": "Capture in {seconds} seconds",
    "conversations.screenshotDelayedHint":
      "Leaves out the TutorHub tab · time to switch to the window you want",
    "conversations.screenshotCountdown":
      "Capturing in {seconds} seconds. Switch to the window you want.",
    "conversations.screenshotCancel": "Cancel",
    "conversations.screenshotCancelled": "Screenshot cancelled.",
    "conversations.screenshotFailed":
      "Could not take a screenshot. Try again or paste an image with Ctrl+V.",
    "conversations.screenshotRetry": "Try again",
    "conversations.screenshotDismiss": "Dismiss",
    "conversations.screenshotEditorTitle": "Crop screenshot",
    "conversations.screenshotClose": "Close",
    "conversations.screenshotEditorHint":
      "Drag to choose the area to keep. Arrow keys move it, Shift + arrow keys resize it, Enter uses the image.",
    "conversations.screenshotSelection":
      "Selection {width} × {height} px at {x}, {y}",
    "conversations.screenshotSelectionRole": "selection",
    "conversations.screenshotSize": "{width} × {height} px",
    "conversations.screenshotSelectAll": "Select all",
    "conversations.screenshotRetake": "Retake",
    "conversations.screenshotUse": "Use image",
    "conversations.screenshotExporting": "Preparing image",
    "conversations.screenshotExportFailed":
      "Could not prepare the image. Choose a smaller area or retake it.",
    "conversations.contactCard": "Share contact",
    "conversations.contactCardDialogTitle": "Share a contact",
    "conversations.contactCardDialogDescription":
      "Pick one person to share. Recipients see only the name and can message them; email and phone are never shared.",
    "conversations.contactCardSearch": "Search contacts",
    "conversations.contactCardYou": "You",
    "conversations.contactCardYouSuffix": "(you)",
    "conversations.contactCardSend": "Send contact",
    "conversations.contactCardSending": "Sending",
    "conversations.contactCardLoading": "Loading contacts",
    "conversations.contactCardNoMatch": "No matching contacts.",
    "conversations.contactCardListError": "Could not load your contacts.",
    "conversations.contactCardRetry": "Try again",
    "conversations.contactCardMore": "Show more contacts",
    "conversations.contactCardHint":
      "The list shows you and people you have direct chats with.",
    "conversations.contactCardPreviewLabel": "Preview",
    "conversations.contactCardEyebrow": "Contact card",
    "conversations.contactCardLabel": "Contact card for {name}",
    "conversations.contactCardMessage": "Message",
    "conversations.contactCardOpening": "Opening",
    "conversations.contactCardUnavailable":
      "This person is no longer available",
    "conversations.contactCardPreview": "[Contact] {name}",
    "conversations.cardErrorUnavailable":
      "This card can no longer be shared or opened.",
    "conversations.cardErrorForbidden": "You don't have permission to do this.",
    "conversations.cardErrorFeatureOff":
      "This feature is turned off for the workspace.",
    "conversations.cardErrorGeneric": "Something went wrong. Try again.",
    "conversations.instantClass": "Instant class",
    "conversations.instantClassDialogTitle": "{minutes}-minute instant class",
    "conversations.instantClassDialogDescription":
      "Everyone in this conversation is invited; you admit people from the lobby.",
    "conversations.instantClassTitleLabel": "Class name",
    "conversations.instantClassTitleClear": "Clear class name",
    "conversations.instantClassDefaultTitle": "{minutes}-minute instant class",
    "conversations.instantClassDuration": "Duration",
    "conversations.instantClassMinutes": "{minutes} min",
    "conversations.instantClassTitleRequired":
      "Enter a class name (up to 200 characters).",
    "conversations.instantClassCreate": "Create",
    "conversations.instantClassCreating": "Creating class",
    "conversations.instantClassCancel": "Cancel",
    "conversations.instantClassCreated": "Class created.",
    "conversations.instantClassEyebrow": "Instant class",
    "conversations.instantClassLabel": "Instant class {title}",
    "conversations.instantClassCountdown": "Time left",
    "conversations.instantClassStatus": "Status",
    "conversations.instantClassScheduled": "Waiting for the host",
    "conversations.instantClassOpen": "In progress",
    "conversations.instantClassEnded": "Ended",
    "conversations.instantClassCancelled": "Cancelled",
    "conversations.instantClassTimeUp": "Time is up",
    "conversations.instantClassJoin": "Join class",
    "conversations.instantClassNotInvited": "You are not on this class list.",
    "conversations.instantClassClosedNote": "This class has ended.",
    "conversations.instantClassEndedAnnouncement":
      "The instant class has ended.",
    "conversations.instantClassMinutesLeft":
      "{minutes} minutes left in the instant class.",
    "conversations.instantClassPreview": "[Instant class] {title}",
    "conversations.stickerPreview": "[Sticker] {label}",
    "conversations.stickerUnavailable": "Sticker is no longer available",
    "conversations.stickerSendFailed": "Couldn't send the {label} sticker.",
    "conversations.stickerSent": "Sent the {label} sticker",
    "conversations.composerLocked": "New messages are turned off",
    "conversations.welcomeClassTitle": "Your class starts here",
    "conversations.welcomeMembersTitle": "Add members",
    "conversations.welcomeMembersDescription":
      "Share the class and invite learners",
    "conversations.welcomeSessionsTitle": "Manage sessions & materials",
    "conversations.welcomeSessionsDescription":
      "Schedule a session or upload lesson materials",
    "conversations.welcomeDirectDescription":
      "Say hello to start the conversation.",
    "conversations.welcomeRoomDescription":
      "Messages from this room are kept here.",
    "nav.tasks": "Tasks",
    "nav.drive": "Resources",
    "nav.workspace": "Workspace",
    "nav.settings": "Settings",
    "nav.notifications": "Notifications",
    "notificationBell.open": "Open notification center",
    "notificationBell.openUnread": "Open notification center, {count} unread",
    "notificationBell.openUnreadCapped":
      "Open notification center, at least {count} unread",
    "notificationBell.unreadChanged": "You have {count} unread notifications",
    "notificationBell.unreadChangedCapped":
      "You have at least {count} unread notifications",
    "notifications.kicker": "Activity center",
    "notifications.title": "Notifications",
    "notifications.description": "Follow updates in the active workspace.",
    "notifications.preferencesAction": "Notification preferences",
    "notifications.refresh": "Refresh",
    "notifications.refreshing": "Refreshing...",
    "notifications.filterLabel": "Notification filters",
    "notifications.filterAll": "All",
    "notifications.filterUnread": "Unread",
    "notifications.loading": "Loading notifications",
    "notifications.loadedCount": "{count} notifications loaded",
    "notifications.emptyTitle": "No notifications yet",
    "notifications.emptyDescription":
      "New workspace notifications will appear here.",
    "notifications.unreadEmptyTitle": "You are all caught up",
    "notifications.unreadEmptyDescription":
      "There are no unread notifications in this workspace.",
    "notifications.errorTitle": "Notifications unavailable",
    "notifications.errorDescription":
      "The notification service is temporarily unavailable.",
    "notifications.capabilitiesErrorTitle": "Notification status unavailable",
    "notifications.capabilitiesErrorDescription":
      "The workspace feature configuration could not be loaded. Try again.",
    "availabilityPolls.capabilitiesErrorTitle":
      "Availability poll status unavailable",
    "availabilityPolls.capabilitiesErrorDescription":
      "The workspace feature configuration could not be loaded. Try again.",
    "notifications.forbiddenTitle": "Notification center unavailable",
    "notifications.forbiddenDescription":
      "The feature is not enabled or this session cannot access it.",
    "notifications.refreshError":
      "The list could not be refreshed. Previously loaded items are still available.",
    "notifications.markRead": "Mark as read",
    "notifications.markingRead": "Updating...",
    "notifications.markAllRead": "Mark all as read",
    "notifications.markingAllRead": "Updating...",
    "notifications.markError": "Read status could not be updated. Try again.",
    "notifications.loadMore": "Load more notifications",
    "notifications.loadingMore": "Loading more...",
    "notifications.loadMoreError":
      "The next page could not be loaded. The current list is still available.",
    "notifications.openTarget": "Open related content",
    "notifications.noTarget": "No related link",
    "notifications.unread": "Unread",
    "notifications.read": "Read",
    "notifications.template.classFallback": "your class",
    "notifications.template.sessionScheduledTitle": "New class session",
    "notifications.template.sessionScheduledBody":
      "{className} has a new session {startsAt}.",
    "notifications.template.sessionUpdatedTitle": "Class session updated",
    "notifications.template.sessionUpdatedBody":
      "A session for {className} was updated {startsAt}.",
    "notifications.template.sessionCancelledTitle": "Class session cancelled",
    "notifications.template.sessionCancelledBody":
      "A session for {className} was cancelled.",
    "notifications.template.sessionReminderTitle": "Class starts soon",
    "notifications.template.sessionReminderBody":
      "A session for {className} starts {startsAt}.",
    "notifications.template.unknownTitle": "New update",
    "notifications.template.unknownBody":
      "There is a new update in your workspace.",
    "notificationPreferences.back": "← Back to notifications",
    "notificationPreferences.kicker": "Personal preferences",
    "notificationPreferences.title": "Notification preferences",
    "notificationPreferences.description":
      "Adjust delivery channels, schedule reminders, and quiet hours for this workspace.",
    "notificationPreferences.loading": "Loading notification preferences",
    "notificationPreferences.errorTitle": "Preferences unavailable",
    "notificationPreferences.errorDescription":
      "Notification preferences are temporarily unavailable.",
    "notificationPreferences.inAppLabel": "In-app notifications",
    "notificationPreferences.inAppHint":
      "Show updates in the TutorHub notification center.",
    "notificationPreferences.emailLabel": "Email notifications",
    "notificationPreferences.emailHint":
      "This preference takes effect when email is enabled in P3-05A.",
    "notificationPreferences.reminderLabel": "Class reminder",
    "notificationPreferences.reminderHint":
      "Save the default lead time; reminders will be delivered when P3-05A delivery is enabled.",
    "notificationPreferences.reminderMinutes": "{count} minutes before",
    "notificationPreferences.reminderDay": "1 day before",
    "notificationPreferences.quietHoursLabel": "Enable quiet hours",
    "notificationPreferences.quietHoursHint":
      "Save this quiet-hours interval; holding delivery takes effect when P3-05A delivery is enabled.",
    "notificationPreferences.quietStartLabel": "Starts",
    "notificationPreferences.quietEndLabel": "Ends",
    "notificationPreferences.timezone": "Timezone: {timezone}",
    "notificationPreferences.quietRangeError":
      "Quiet hours must start and end at different times.",
    "notificationPreferences.save": "Save preferences",
    "notificationPreferences.saving": "Saving...",
    "notificationPreferences.saved": "Notification preferences saved.",
    "notificationPreferences.saveError":
      "Notification preferences could not be saved. Try again.",
    "notificationPreferences.conflict":
      "These preferences changed elsewhere. Load the latest version.",
    "notificationPreferences.reload": "Load latest version",
    "profile.kicker": "Personal account",
    "profile.title": "Profile and identities",
    "profile.description":
      "Manage the profile shown across TutorHub and the sign-in methods linked to your account.",
    "profile.loading": "Loading your profile",
    "profile.loadError": "Your profile could not be loaded. Please try again.",
    "profile.loadErrorTitle": "Profile unavailable",
    "profile.detailsTitle": "Profile details",
    "profile.detailsDescription":
      "Your display name and timezone are used consistently in classes, calendars, and notifications.",
    "profile.displayNameLabel": "Display name",
    "profile.displayNameHint": "Up to 120 Unicode characters.",
    "profile.displayNameRequired": "Enter a display name.",
    "profile.displayNameTooLong":
      "The display name cannot exceed 120 characters.",
    "profile.localeLabel": "Preferred language",
    "profile.localeVietnamese": "Tiếng Việt",
    "profile.localeEnglish": "English",
    "profile.timezoneLabel": "Timezone",
    "profile.timezoneHint": "Use an IANA timezone, for example Europe/London.",
    "profile.timezoneRequired": "Enter a timezone.",
    "profile.timezoneInvalid": "Enter a valid IANA timezone.",
    "profile.avatarTitle": "Profile picture",
    "profile.avatarDescription":
      "The image is stored in object storage; Core API only keeps its object key.",
    "profile.avatarPresent": "Profile picture set",
    "profile.avatarEmpty": "No profile picture",
    "profile.avatarRemove": "Remove picture",
    "profile.save": "Save changes",
    "profile.saving": "Saving...",
    "profile.saved": "Profile updated.",
    "profile.saveError":
      "The profile could not be updated. Check the fields and try again.",
    "profile.reauthRequired":
      "Your authentication is no longer recent enough for this security-sensitive action.",
    "profile.identityTitle": "Sign-in identities",
    "profile.identityDescription":
      "Link another identity provider or revoke a sign-in method you no longer use.",
    "profile.identityLink": "Link identity",
    "profile.identityLinking": "Preparing link...",
    "profile.identityLoading": "Loading linked identities",
    "profile.identityLoadError": "The linked identities could not be loaded.",
    "profile.identityLoadErrorTitle": "Identities unavailable",
    "profile.identityEmpty": "No linked identities",
    "profile.identityEmptyDescription":
      "Link an identity provider to secure access to your account.",
    "profile.identityVerified": "Verified",
    "profile.identityUnverified": "Unverified",
    "profile.identityLastUsed": "Last used {date}",
    "profile.identityUnlink": "Unlink",
    "profile.identityUnlinking": "Unlinking...",
    "profile.identityLastProtected":
      "The last sign-in method cannot be removed.",
    "profile.identityUnlinked": "Identity unlinked.",
    "profile.identityLinkGoogle": "Link Google",
    "profile.identityLinkMicrosoft": "Link Microsoft",
    "profile.identityLinked": "Sign-in identity linked.",
    "profile.identityProviderFacebook": "Facebook",
    "profile.identityProviderGoogle": "Google",
    "profile.identityProviderMicrosoft": "Microsoft",
    "profile.identityEmailUnverifiedTitle":
      "The sign-in identity wasn't linked",
    "profile.identityEmailUnverified":
      "The provider didn't confirm the email address of the account you chose, so TutorHub didn't link it.",
    "profile.identityEmailUnverifiedMicrosoft":
      "For a Microsoft account: sign out, choose “Sign in with Microsoft”, then verify your email with a one-time code. If that email belongs to this account, TutorHub offers to link it after you sign in again.",
    "profile.identityEmailUnverifiedOther":
      "For other providers, verify the email with the provider, then try linking again.",
    "profile.identityEmailUnverifiedSignOut": "Sign out",
    "profile.identityActionError":
      "The identity action could not be completed. Please try again.",
    "profile.passwordTitle": "Password",
    "profile.passwordDescription":
      "Use a password to sign in directly with your email. Setting or changing it signs out your sessions on other devices.",
    "profile.passwordLoading": "Loading password status",
    "profile.passwordLoadError":
      "Your password status could not be loaded. Please try again.",
    "profile.passwordLoadErrorTitle": "Password status unavailable",
    "profile.passwordForbiddenTitle": "Password management unavailable",
    "profile.passwordForbidden":
      "This session is not allowed to manage the password. Sign in again, then try again.",
    "profile.passwordSet": "Password set",
    "profile.passwordNotSet": "No password yet",
    "profile.passwordNotSetDescription":
      "This account has no password yet. Set one to also sign in with your email.",
    "profile.passwordUpdatedAt": "Last changed {date}",
    "profile.passwordDisabled":
      "Password sign-in is turned off for this TutorHub deployment, so the password can't be set or changed right now. Contact your administrator if you need it.",
    "profile.passwordFormSetTitle": "Set a password",
    "profile.passwordFormChangeTitle": "Change password",
    "profile.passwordCurrentLabel": "Current password",
    "profile.passwordNewLabel": "New password",
    "profile.passwordConfirmLabel": "Confirm new password",
    "profile.passwordNewHint":
      "At least {min} characters; avoid common or leaked passwords.",
    "profile.passwordCurrentRequired": "Enter your current password.",
    "profile.passwordTooShort":
      "The new password must be at least {min} characters.",
    "profile.passwordMismatch": "The passwords don't match.",
    "profile.passwordSubmitSet": "Set password",
    "profile.passwordSubmitChange": "Change password",
    "profile.passwordSaving": "Saving password...",
    "profile.passwordSubmitWait": "{label} ({seconds}s)",
    "profile.passwordSetDone":
      "Password set. Your other sessions have been signed out.",
    "profile.passwordChangedDone":
      "Password changed. Your other sessions have been signed out.",
    "profile.passwordReauthRequired":
      "For your security, confirm it's you before setting or changing your password (you must have signed in or confirmed within the last 10 minutes).",
    "profile.passwordVerifiedEmailRequired":
      "Your account email must be verified before you can set a password. Log in with a code sent to your email, then try again.",
    "profile.passwordInvalidCurrent": "The current password is incorrect.",
    "profile.passwordUnchanged":
      "The new password must be different from the current one.",
    "profile.passwordPolicy":
      "This password is too weak or appears on a list of common or leaked passwords. Choose a stronger password.",
    "profile.passwordRateLimited":
      "Too many attempts. Please wait a moment and try again.",
    "profile.passwordRateLimitedWait":
      "Too many attempts. Please try again in {seconds} seconds.",
    "profile.passwordBusy":
      "TutorHub is busy right now. Please try again shortly.",
    "profile.passwordBusyWait":
      "TutorHub is busy right now. Please try again in {seconds} seconds.",
    "profile.passwordNetworkError":
      "Couldn't reach TutorHub. Check your connection and try again.",
    "profile.passwordSaveError":
      "The password could not be saved. Please try again.",
    "profile.identityReauthRequired":
      "Confirm it's you (within the last 10 minutes) before linking or unlinking an identity.",
    "stepUp.open": "Confirm it's you",
    "stepUp.title": "Confirm it's you",
    "stepUp.description":
      "This action needs you to have confirmed your identity in the last 10 minutes. Once you confirm, TutorHub continues where you left off.",
    "stepUp.closeLabel": "Close confirmation dialog",
    "stepUp.cancel": "Cancel",
    "stepUp.loading": "Loading confirmation options",
    "stepUp.loadErrorTitle": "Confirmation options unavailable",
    "stepUp.loadError":
      "We couldn't load your identity confirmation options. Please try again.",
    "stepUp.methodGroup": "Confirmation method",
    "stepUp.methodPassword": "Password",
    "stepUp.methodEmailCode": "Email code",
    "stepUp.passwordLabel": "Current password",
    "stepUp.passwordRequired": "Enter your password.",
    "stepUp.passwordInvalid":
      "The password is incorrect or temporarily locked. Please try again.",
    "stepUp.emailCodeIntro":
      "TutorHub will send a 6-digit code to your account's verified email.",
    "stepUp.sendCode": "Send code",
    "stepUp.resendCode": "Resend code",
    "stepUp.sendingCode": "Sending code...",
    "stepUp.codeWait": "{label} ({seconds}s)",
    "stepUp.codeSent":
      "We sent a code to your email. It's valid for {minutes} minutes; you can resend it after {seconds} seconds.",
    "stepUp.codeExpired": "The code has expired. Send a new one.",
    "stepUp.codeLabel": "Verification code",
    "stepUp.codeHint": "6 digits.",
    "stepUp.codeRequired": "Send a code before confirming.",
    "stepUp.codeFormat": "Enter the 6-digit code.",
    "stepUp.codeInvalid":
      "The code is incorrect or expired. Check it or send a new one.",
    "stepUp.submit": "Confirm",
    "stepUp.submitting": "Confirming...",
    "stepUp.submitWait": "{label} ({seconds}s)",
    "stepUp.rateLimited": "Too many attempts. Try again in {seconds} seconds.",
    "stepUp.rateLimitedNoWait":
      "Too many attempts. Wait a moment and try again.",
    "stepUp.busy": "TutorHub is busy. Try again in {seconds} seconds.",
    "stepUp.busyNoWait":
      "TutorHub is busy or this feature is temporarily unavailable. Try again later.",
    "stepUp.conflict":
      "Your session just changed (for example in another tab). Refresh the session and try again.",
    "stepUp.refreshSession": "Refresh session",
    "stepUp.refreshingSession": "Refreshing...",
    "stepUp.sessionExpired": "Your session has expired. Please sign in again.",
    "stepUp.network":
      "Couldn't reach TutorHub. Check your connection and try again.",
    "stepUp.generic":
      "We couldn't confirm it's you right now. Please try again.",
    "stepUp.fallbackDescription":
      "To protect your account, sign in again and then repeat this action within 10 minutes.",
    "stepUp.signInAgain": "Sign in again",
    "stepUp.oidcDescription":
      "Your account has no password or verified email to confirm with here. Confirm through the sign-in portal instead.",
    "stepUp.continueWithPortal": "Continue with the sign-in portal",
    "stepUp.noMethodDescription":
      "No confirmation method is available for this account. Sign out, sign in again, then repeat the action within 10 minutes.",
    "stepUp.signOut": "Sign out",
    "stepUp.signingOut": "Signing out...",
    "stepUp.methodPasskey": "Passkey",
    "stepUp.passkeyIntro":
      "Use your device's screen lock, fingerprint, face or security key to confirm.",
    "stepUp.passkeyOnlyIntro":
      "This session can only be confirmed with a passkey. Use your device's screen lock, fingerprint, face or security key.",
    "stepUp.passkeySubmit": "Confirm with passkey",
    "stepUp.passkeyWaiting": "Waiting for your passkey...",
    "stepUp.passkeyCancelled":
      "Passkey verification was cancelled. Try again or choose another method.",
    "stepUp.passkeyInvalid":
      "We couldn't verify this passkey. Try again or choose another method.",
    "stepUp.passkeyClone":
      "This passkey can't be accepted because it may have been copied. Choose another method and review your passkeys in Settings.",
    "stepUp.passkeyUnavailable":
      "No usable passkey is left on this account. Choose another method.",
    "stepUp.passkeyUnsupported":
      "This browser doesn't support passkeys. Choose another method.",
    "stepUp.passkeyFailed":
      "The passkey couldn't be used right now. Please try again.",
    "stepUp.passkeyBrowserUnsupported":
      "This session can only be confirmed with a passkey, but this browser doesn't support passkeys. Sign out and sign in again to continue.",
    "security.overviewTitle": "Account security",
    "security.overviewDescription":
      "Verification status, your latest identity confirmation and the methods you can use to sign in.",
    "security.overviewLoading": "Loading security overview",
    "security.overviewErrorTitle": "Security overview unavailable",
    "security.overviewError":
      "We couldn't load your security overview. Please try again.",
    "security.forbiddenTitle": "Security details unavailable",
    "security.forbidden":
      "This session can't view these details. Sign in again and try again.",
    "security.retryWait": "{label} ({seconds}s)",
    "security.rateLimited":
      "Too many requests. Try again in {seconds} seconds.",
    "security.busy":
      "This feature is temporarily unavailable. Try again in {seconds} seconds.",
    "security.networkError":
      "Couldn't reach TutorHub. Check your connection and try again.",
    "security.emailLabel": "Email",
    "security.emailVerified": "Verified",
    "security.emailUnverified": "Not verified",
    "security.passwordLabel": "Password",
    "security.passwordSet": "Set",
    "security.passwordNotSet": "Not set",
    "security.mfaLabel": "Two-step verification",
    "security.mfaOff": "Off",
    "security.recentAuthLabel": "Identity confirmation",
    "security.recentAuthActive": "Valid until {time}",
    "security.recentAuthInactive": "Not confirmed in the last 10 minutes",
    "security.recentAuthHint":
      "Sensitive actions such as changing your password, linking identities or managing invitations need an identity confirmation from the last 10 minutes.",
    "security.confirmNow": "Confirm now",
    "security.methodsTitle": "Sign-in methods",
    "security.methodsLoading": "Loading sign-in methods",
    "security.methodsErrorTitle": "Sign-in methods unavailable",
    "security.methodsError":
      "We couldn't load your sign-in methods. Please try again.",
    "security.methodsEmpty": "No sign-in methods yet",
    "security.methodsEmptyDescription":
      "Set a password or link an identity to add a way to sign in.",
    "security.methodPassword": "Password",
    "security.methodPasswordChanged": "Last changed {date}",
    "security.methodPasswordNoDate": "Password set",
    "security.kindEmail": "Email sign-in code",
    "security.kindOidc": "Single sign-on (OIDC)",
    "security.kindOauth": "{provider} account",
    "security.kindOauthGeneric": "Linked account",
    "security.kindPhone": "Phone number",
    "security.kindPasskey": "Passkey",
    "security.methodLastUsed": "Last used {date}",
    "security.methodNeverUsed": "Not used to sign in yet",
    "security.sessionsTitle": "Signed-in devices",
    "security.sessionsDescription":
      "Active sessions on your browsers and devices. Sign out any device you don't recognize.",
    "security.sessionsLoading": "Loading signed-in devices",
    "security.sessionsErrorTitle": "Signed-in devices unavailable",
    "security.sessionsError":
      "We couldn't load your sessions. Please try again.",
    "security.sessionsEmpty": "No active sessions",
    "security.sessionsEmptyDescription": "No active sessions were found.",
    "security.sessionUnknownDevice": "Unknown device",
    "security.sessionCurrent": "This device",
    "security.sessionMethods": "Signed in with: {methods}",
    "security.sessionCreated": "Started {date}",
    "security.sessionLastSeen": "Last active {date}",
    "security.sessionPersistent": "Stays signed in until {date}",
    "security.sessionExpires": "Expires {date}",
    "security.sessionRevoke": "Sign out",
    "security.sessionRevokeFor": "Sign out {device} (started {date})",
    "security.sessionRevoking": "Signing out...",
    "security.sessionRevoked": "{device} has been signed out.",
    "security.sessionGone": "That session had already ended.",
    "security.sessionCannotRevokeCurrent":
      "You can't sign out this device here. Use the app's Sign out button instead.",
    "security.sessionActionError":
      "We couldn't sign out that session. Please try again.",
    "security.authMethodPassword": "Password",
    "security.authMethodEmailCode": "Email code",
    "security.authMethodFederated": "Single sign-on",
    "security.authMethodTotp": "Authenticator app",
    "security.authMethodPasskey": "Passkey",
    "security.authMethodUnknown": "Other method",
    "security.revokeOthers": "Sign out of all other devices",
    "security.revokeOthersNone": "Only this device is signed in.",
    "security.revokeOthersTitle": "Sign out of all other devices?",
    "security.revokeOthersDescription":
      "{count} other session(s) will end right away. This device stays signed in.",
    "security.revokeOthersConfirm": "Sign out other devices",
    "security.revokeOthersRunning": "Signing out...",
    "security.revokeOthersDone": "Signed out {count} other session(s).",
    "security.revokeOthersNoneDone":
      "There were no other sessions to sign out.",
    "security.cancel": "Cancel",
    "security.dialogCloseLabel": "Close dialog",
    "security.passkeysLabel": "Passkeys",
    "security.passkeyCount": "{count} passkey(s)",
    "security.passkeyNone": "None",
    "security.methodPasskeys": "Passkeys",
    "security.methodPasskeyCount": "{count} active passkey(s)",
    "passkeys.title": "Passkeys",
    "passkeys.description":
      "Sign in without a password using your screen lock, fingerprint or a security key. Passkeys stay on your device or password manager; TutorHub only keeps the public key.",
    "passkeys.add": "Add a passkey",
    "passkeys.addTitle": "Add a new passkey",
    "passkeys.nameLabel": "Passkey name",
    "passkeys.nameHint": "Helps you recognise the device. Up to 80 characters.",
    "passkeys.nameRequired": "Enter a name for the passkey.",
    "passkeys.nameTooLong": "Passkey names can be at most 80 characters.",
    "passkeys.nameInvalid":
      "The passkey name contains characters that aren't allowed.",
    "passkeys.create": "Create passkey",
    "passkeys.creating": "Waiting for your device...",
    "passkeys.cancel": "Cancel",
    "passkeys.added": 'Passkey "{label}" added.',
    "passkeys.loading": "Loading passkeys",
    "passkeys.errorTitle": "Passkeys unavailable",
    "passkeys.error": "We couldn't load your passkeys. Please try again.",
    "passkeys.empty": "No passkeys yet",
    "passkeys.emptyDescription":
      "Add a passkey to sign in faster and more securely without a password.",
    "passkeys.synced": "Synced",
    "passkeys.deviceBound": "Device-bound",
    "passkeys.created": "Created {date}",
    "passkeys.lastUsed": "Last used {date}",
    "passkeys.neverUsed": "Not used to sign in yet",
    "passkeys.rename": "Rename",
    "passkeys.renameFor": "Rename passkey {label}",
    "passkeys.save": "Save name",
    "passkeys.saving": "Saving...",
    "passkeys.renamed": "Passkey renamed.",
    "passkeys.remove": "Remove",
    "passkeys.removeFor": "Remove passkey {label}",
    "passkeys.removeTitle": "Remove this passkey?",
    "passkeys.removeDescription":
      'You won\'t be able to sign in to TutorHub with "{label}" any more. It may still appear on your device; remove it there too if you no longer need it.',
    "passkeys.removeConfirm": "Remove passkey",
    "passkeys.removing": "Removing...",
    "passkeys.removed": "Passkey removed.",
    "passkeys.lastMethod":
      "You can't remove this passkey because it's your last sign-in method. Set a password or link another sign-in method first.",
    "passkeys.exists": "This passkey is already registered to your account.",
    "passkeys.createCancelled": "Passkey creation was cancelled.",
    "passkeys.unsupported": "This browser doesn't support passkeys.",
    "passkeys.unsupportedNote":
      "This browser can't create passkeys. You can still rename or remove existing ones.",
    "passkeys.notFound":
      "This passkey no longer exists. The list has been refreshed.",
    "passkeys.reauthRequired":
      "Confirm it's you to continue with this passkey action.",
    "passkeys.rateLimited":
      "Too many attempts. Please try again in {seconds} seconds.",
    "passkeys.rateLimitedNoWait":
      "Too many attempts. Please try again in a few minutes.",
    "passkeys.busy":
      "TutorHub is busy right now. Please try again in {seconds} seconds.",
    "passkeys.busyNoWait":
      "TutorHub is busy right now. Please try again in a few minutes.",
    "passkeys.network":
      "Couldn't reach TutorHub. Check your connection and try again.",
    "passkeys.invalidName":
      "That passkey name isn't valid. Use 1–80 characters.",
    "passkeys.actionError":
      "We couldn't complete that passkey action. Please try again.",
    "passkeys.defaultName": "Passkey",
    "security.authMethodPhone": "Phone code",
    "security.phoneLabel": "Phone number",
    "security.phoneNone": "Not added",
    "security.phoneVerified": "Verified",
    "security.phoneStale": "Re-verification needed",
    "security.methodPhoneVerified": "Added {date}",
    "security.methodPhoneLastUsed": "Last used or verified {date}",
    "phone.title": "Phone number",
    "phone.description":
      "Sign in quickly with a code sent by SMS to your mobile number. Your account keeps its main email address, and the number is never used to confirm sensitive actions.",
    "phone.loading": "Loading your phone number",
    "phone.errorTitle": "Couldn't load your phone number",
    "phone.error": "Your phone number couldn't be loaded. Try again.",
    "phone.empty": "No phone number yet",
    "phone.emptyDescription":
      "Add a mobile number to sign in quickly with an SMS code. Every account keeps its main email address for sign-in and notices.",
    "phone.add": "Add phone number",
    "phone.change": "Change phone number",
    "phone.reverify": "Verify again",
    "phone.remove": "Remove phone number",
    "phone.verified": "Verified",
    "phone.stale": "Re-verification needed",
    "phone.staleExplanation":
      "This number hasn't been used for a while, so it can't sign you in on its own until you verify it again.",
    "phone.country": "Country: {country}",
    "phone.verifiedAt": "Added {date}",
    "phone.lastUsedAt": "Last used or verified {date}",
    "phone.formAddTitle": "Add a new phone number",
    "phone.formChangeTitle": "Change to another phone number",
    "phone.formReverifyTitle": "Verify your phone number again",
    "phone.reverifyHint":
      "Enter {number} again to receive a new verification code.",
    "phone.countryLabel": "Country code",
    "phone.numberLabel": "Mobile number",
    "phone.numberHint":
      "For example 0912 345 678 or +84 912 345 678. Landlines and hotline numbers aren't accepted.",
    "phone.numberRequired": "Enter a mobile number.",
    "phone.sendCode": "Send verification code",
    "phone.sending": "Sending...",
    "phone.codeSent": "A 6-digit code was sent to {destination}.",
    "phone.codeSentAfterStepUp":
      "Identity confirmed. A new 6-digit code was sent to {destination}.",
    "phone.codeExpiresIn": "The code expires in {time}.",
    "phone.codeExpired":
      "This code has expired. Resend the code to get a new one.",
    "phone.codeLabel": "6-digit verification code",
    "phone.codeRequired": "Enter the 6-digit code.",
    "phone.codeFormat": "The code has exactly 6 digits.",
    "phone.verify": "Verify number",
    "phone.verifying": "Verifying...",
    "phone.resend": "Resend code",
    "phone.resendWait": "Resend code ({seconds}s)",
    "phone.otherNumber": "Use another number",
    "phone.cancel": "Cancel",
    "phone.added": "Phone number {number} added.",
    "phone.changed": "Phone number changed to {number}.",
    "phone.reverified": "Phone number {number} verified again.",
    "phone.removed":
      "Phone number removed. Your other devices were signed out.",
    "phone.removeTitle": "Remove this phone number?",
    "phone.removeDescription":
      "You won't be able to sign in with codes sent to {number} anymore. To protect your account, your other devices will be signed out.",
    "phone.removeConfirm": "Remove number",
    "phone.removing": "Removing...",
    "phone.invalidNumber":
      "This number isn't valid or supported. Enter a mobile number from a supported country (landlines and hotline numbers aren't accepted).",
    "phone.codeInvalid":
      "That verification code is incorrect or has expired. Check it or resend the code.",
    "phone.inUse":
      "This number can't be added to your account. Use another mobile number.",
    "phone.lastMethod":
      "This number can't be removed because it's your last available sign-in method. Set a password, add a passkey or link another identity first.",
    "phone.reauthRequired":
      "Confirm it's you to keep changing your phone number.",
    "phone.assuranceRequired":
      "Your account uses a passkey or an authenticator app, so verify with one of them before changing your phone number.",
    "phone.delivery":
      "Phone codes are temporarily unavailable. Try again later.",
    "phone.rateLimited": "Too many attempts. Try again in {seconds} seconds.",
    "phone.rateLimitedNoWait": "Too many attempts. Try again in a few minutes.",
    "phone.busy": "TutorHub is busy. Try again in {seconds} seconds.",
    "phone.busyNoWait": "TutorHub is busy. Try again in a few minutes.",
    "phone.network":
      "Couldn't reach TutorHub. Check your connection and try again.",
    "phone.actionError":
      "The phone number action couldn't be completed. Try again.",
    "shell.navigation": "Primary navigation",
    "shell.openNavigation": "Open navigation",
    "shell.closeNavigation": "Close navigation",
    "shell.language": "Language",
    "shell.profile": "Preview profile",
    "shell.role.teacher": "Instructor",
    "shell.role.student": "Learner",
    "shell.role.guest": "Guest",
    "shell.role.admin": "Organization admin",
    "shell.accountSettings": "Account settings",
    "shell.online": "Online",
    "shell.offline": "Offline",
    "shell.offlineMessage": "Some data may be out of date.",
    "shell.retryConnection": "Retry connection",
    "shell.skip": "Skip to main content",
    "shell.navGroup.learning": "Learning",
    "shell.navGroup.manage": "Manage",
    "shell.collapseSidebar": "Collapse sidebar",
    "systemSettings.title": "System",
    "systemSettings.description":
      "Language, connection, notifications and your session on this device.",
    "systemSettings.languageHint":
      "The TutorHub interface language on this device.",
    "systemSettings.connection": "Connection",
    "systemSettings.connectionHint": "Your browser's network status.",
    "systemSettings.notifications": "Notifications",
    "systemSettings.notificationsHint":
      "Open the workspace notification center.",
    "systemSettings.session": "Session",
    "systemSettings.signOutHint": "End your TutorHub session on this device.",
    "shell.expandSidebar": "Expand sidebar",
    "shell.presence.online": "Active",
    "shell.presence.offline": "Offline",
    "shell.search": "Search",
    "shell.searchPlaceholder": "Search…",
    "shell.searchHint": "Search ({shortcut})",
    "shell.collapseSidebarHint": "Collapse sidebar ({shortcut})",
    "shell.expandSidebarHint": "Expand sidebar ({shortcut})",
    "shell.help": "Help",
    "shell.darkMode": "Dark mode",
    "shell.newTag": "New",
    "shell.newTagDescription": "New feature",
    "shell.unreadBadge": "{count} unread",
    "shell.classesCount": "{count} in total",
    "shell.upcomingCount": "{count} upcoming",
    "shell.classesFilters": "Classroom filters",
    "shell.classesFilter.all": "All classrooms",
    "shell.classesFilter.active": "Active",
    "shell.classesFilter.archived": "Archived",
    "shell.accountMenu": "Account",
    "shell.helpAndShortcuts": "Help & shortcuts",
    "shell.theme": "Appearance",
    "shell.themeLight": "Light",
    "shell.themeDark": "Dark",
    "systemSettings.themeHint":
      "Light or dark for the whole app on this device.",
    "command.title": "Search and jump",
    "command.description":
      "Find a page, a quick action or content in this workspace.",
    "command.inputLabel": "Search pages, actions or content",
    "command.placeholder": "Search pages, actions or content…",
    "command.groupNavigation": "Navigate",
    "command.groupActions": "Quick actions",
    "command.groupWorkspace": "In this workspace",
    "command.results": "Search results",
    "command.noMatches": "No page or action matches “{query}”.",
    "command.workspaceHint":
      "Type at least 2 characters to search sessions, conversations and files in this workspace.",
    "command.workspaceLoading": "Searching this workspace…",
    "command.workspaceEmpty": "Nothing in this workspace matches “{query}”.",
    "command.workspaceError": "Workspace results could not be loaded.",
    "command.darkOn": "Turn on dark mode",
    "command.darkOff": "Turn off dark mode",
    "command.openHelp": "Open Help & shortcuts",
    "command.hint": "↑↓ to move · Enter to open · Esc to close",
    "command.close": "Close search",
    "help.title": "Help & shortcuts",
    "help.description":
      "Keyboard shortcuts, quick guides by area and your session status.",
    "help.shortcutsTitle": "Keyboard shortcuts",
    "help.shortcutSearch": "Search and jump",
    "help.shortcutSidebar": "Collapse or expand the sidebar",
    "help.shortcutFormat": "Bold, italic, underline in the message composer",
    "help.shortcutCode": "Insert a code block in the message composer",
    "help.shortcutNewline":
      "New line while writing a message or asking Lavie AI",
    "help.shortcutEscape": "Close a dialog or the navigation drawer",
    "help.guidesTitle": "Quick guides",
    "help.guideClassrooms": "Classrooms & live rooms",
    "help.guideClassroomsHint":
      "Create classes, invite members and join live classrooms.",
    "help.guideMessages": "Messages & Lavie AI",
    "help.guideMessagesNoLavie": "Messages",
    "help.guideMessagesHint": "Talk with your classes and ask Lavie AI.",
    "help.guideMessagesHintNoLavie":
      "Chat one-to-one or with whole classes of instructors and learners.",
    "help.guideCalendar": "Calendar & availability polls",
    "help.guideCalendarHint":
      "See upcoming sessions and pick a time that suits everyone.",
    "help.guideSecurity": "Account security (2FA / passkeys)",
    "help.guideSecurityHint":
      "Turn on two-step verification and sign in with a passkey.",
    "help.statusTitle": "Session & system status",
    "help.statusConnection": "Connection",
    "help.statusWorkspace": "Workspace",
    "help.statusRole": "Role",
    "help.openSystemSettings": "Open Settings › System",
    "help.close": "Close help",
    "auth.signInTitle": "Sign in to TutorHub",
    "auth.signInDescription":
      "Continue through your organization's approved identity provider. TutorHub does not store provider passwords or tokens in the browser.",
    "auth.signInAction": "Continue to sign in",
    "auth.signInAgain": "Sign in again",
    "auth.signOut": "Sign out",
    "auth.signedOutTitle": "You are signed out",
    "auth.signedOutDescription":
      "The TutorHub session on this device has been revoked.",
    "auth.unavailableTitle": "We could not verify your session",
    "auth.unavailableDescription":
      "Authentication is currently unavailable. Check your connection or try again later.",
    "workspace.kicker": "Learning workspace setup",
    "workspace.createTitle": "Create your first workspace",
    "workspace.createDescription":
      "A workspace is the private boundary for your members, classes and organization data. You will become its administrator after creation.",
    "workspace.stepIdentity":
      "Establish the organization boundary and admin access.",
    "workspace.stepClasses": "Create classes inside the correct data boundary.",
    "workspace.stepInvite": "Invite instructors and learners in the next step.",
    "workspace.detailsTitle": "Workspace details",
    "workspace.detailsDescription":
      "The name can change later; the short address identifies this workspace.",
    "workspace.nameLabel": "Organization or learning group name",
    "workspace.namePlaceholder": "Example: School of Information Technology",
    "workspace.slugLabel": "Workspace address",
    "workspace.slugHelp": "Use 3–63 lowercase letters, numbers or hyphens.",
    "workspace.createAction": "Create workspace",
    "workspace.creating": "Creating workspace...",
    "workspace.createError":
      "We could not create the workspace. Check the details and try again.",
    "workspace.createAnotherAction": "Create workspace",
    "workspace.createAnotherTitle": "Create another workspace",
    "workspace.createAnotherDescription":
      "Create an independent organization boundary. You will become its administrator and switch to it when creation finishes.",
    "workspace.createAnotherSuccess":
      "The new workspace was created and selected.",
    "workspace.createCloseLabel": "Close the create-workspace form",
    "workspace.selectTitle": "Choose a workspace to continue",
    "workspace.selectDescription":
      "Classes and permissions are always limited to the selected workspace.",
    "workspace.selectError":
      "We could not switch workspaces. Try again or check your membership.",
    "workspace.switching": "Switching workspace...",
    "workspace.activeLabel": "Active workspace",
    "workspace.menuLabel": "Workspaces",
    "workspace.noActive": "You do not have an active workspace to select.",
    "workspace.managementLoading": "Loading workspace information",
    "workspace.managementForbiddenTitle": "You cannot view this workspace",
    "workspace.managementForbiddenDescription":
      "Your current membership cannot view the active workspace.",
    "workspace.managementLoadErrorTitle": "Workspace unavailable",
    "workspace.managementLoadErrorDescription":
      "Check the connection and retry loading the workspace information.",
    "workspace.managementKicker": "Organization boundary",
    "workspace.managementTitle": "Workspace information",
    "workspace.managementDescription":
      "Review the active data boundary, your role, and organization settings.",
    "workspace.statusActive": "Active",
    "workspace.statusSuspended": "Suspended",
    "workspace.statusArchived": "Archived",
    "workspace.overviewTitle": "Workspace overview",
    "workspace.overviewDescription":
      "Core API limits this information to the active workspace.",
    "workspace.localeLabel": "Default language",
    "workspace.timezoneLabel": "Default timezone",
    "workspace.timezoneHelp":
      "Use an IANA timezone, for example Europe/London.",
    "workspace.roleLabel": "Your role",
    "workspace.updatedLabel": "Last updated",
    "workspace.manageRestrictedTitle": "Administrators manage this workspace",
    "workspace.manageRestrictedDescription":
      "You can still view workspace information; editing and archiving require organization administrator access.",
    "workspace.editTitle": "Workspace settings",
    "workspace.editDescription":
      "Update the name, short address, default language, and timezone.",
    "workspace.nameValidation": "The name must contain 2–120 characters.",
    "workspace.slugValidation":
      "The address must use 3–63 lowercase letters, numbers, or hyphens.",
    "workspace.timezoneValidation": "Enter a valid IANA timezone.",
    "workspace.updateAction": "Save settings",
    "workspace.updating": "Saving...",
    "workspace.updateSuccess": "Workspace updated.",
    "workspace.updateError": "The workspace could not be updated. Try again.",
    "workspace.updateForbidden":
      "Your current session can no longer update this workspace.",
    "workspace.updateConflict":
      "The workspace changed elsewhere. Load the latest version before saving again.",
    "workspace.reloadLatest": "Load latest version",
    "workspace.archiveTitle": "Archive workspace",
    "workspace.archiveDescription":
      "Archiving blocks new business activity without deleting historical data.",
    "workspace.archiveAction": "Archive workspace",
    "workspace.archiveCloseLabel": "Close archive confirmation",
    "workspace.archiveConfirmTitle": "Confirm workspace archive",
    "workspace.archiveConfirmDescription":
      "You are about to archive {name}. This rotates the session and removes the workspace from the active context.",
    "workspace.archiveWarning":
      "You must retain at least one other active workspace that you administer.",
    "workspace.archiveConfirmAction": "Confirm archive",
    "workspace.archiving": "Archiving...",
    "workspace.archiveError": "The workspace could not be archived. Try again.",
    "workspace.archiveForbidden":
      "Your current session cannot archive this workspace.",
    "workspace.archiveConflict":
      "The workspace changed or it is your final managed workspace. Load the latest data to check.",
    "workspace.cancelAction": "Cancel",
    "workspace.listTitle": "Your workspaces",
    "workspace.listDescription":
      "Memberships and workspace statuses associated with your account.",
    "workspace.listLoading": "Loading workspace list",
    "workspace.listErrorTitle": "Workspace list unavailable",
    "workspace.listErrorDescription":
      "Your membership list is currently unavailable. Try again.",
    "workspace.listEmptyTitle": "No workspaces",
    "workspace.listEmptyDescription":
      "Workspaces appear here after a membership is created.",
    "workspace.activeShort": "Selected",
    "workspace.auditLink": "View audit log",
    "workspace.auditLinkDescription":
      "Review security-sensitive administrative actions in this workspace.",
    "capabilities.title": "Features and quotas",
    "capabilities.description":
      "These effective values come from the Core API for the active workspace; the UI never invents permissions or limits.",
    "capabilities.loading": "Loading features and quotas",
    "capabilities.refreshing": "Refreshing the latest server values...",
    "capabilities.errorTitle": "Features and quotas unavailable",
    "capabilities.errorDescription":
      "Expansion actions stay safely locked until the server configuration can be loaded.",
    "capabilities.forbiddenTitle": "Workspace configuration unavailable",
    "capabilities.forbiddenDescription":
      "The current membership can no longer read capabilities for this workspace.",
    "capabilities.enabled": "Enabled",
    "capabilities.disabled": "Disabled",
    "capabilities.featureMembershipInvitations": "Member invitations",
    "capabilities.featureClassManagement": "Class management",
    "capabilities.featureClassInviteLinks": "Class invitation links",
    "capabilities.featureClassSessionScheduling": "Class session scheduling",
    "capabilities.featureClassSessionRecurrence": "Recurring class sessions",
    "capabilities.featureConversations": "Conversations",
    "capabilities.featureFileUploads": "File uploads",
    "capabilities.featureClassroomMediaRooms": "Classroom media rooms",
    "capabilities.featureClassroomWhiteboards": "Classroom whiteboards",
    "capabilities.featureClassroomCodeTool": "Classroom code tool",
    "capabilities.featureClassroomCodeCollaboration":
      "Collaborative classroom code workspace",
    "capabilities.featureCodeSnippetLibrary":
      "Durable code snippet library and drafts",
    "capabilities.featureClassroomFilesTool":
      "Classroom Documents (PDF/image) tool",
    "capabilities.featureClassroomPdfCollaboration":
      "Classroom PDF presentation and collaborative annotations",
    "capabilities.featureLavieAI": "Lavie AI assistant",
    "capabilities.featureLavieVoice": "Lavie Voice",
    "capabilities.featureLavieImageGeneration": "Lavie image generation",
    "capabilities.quotaLavieDailyImages": "Lavie images per member per day",
    "capabilities.quotaLavieDailyVoiceMinutes":
      "Lavie voice minutes per member per day",
    "capabilities.featureLavieStudentFullSolutions":
      "Full solutions for students",
    "capabilities.quotaLavieDailyRuns": "Lavie runs per member per day",
    "capabilities.quotaLavieDailyDeepRuns":
      "Deep Lavie runs per member per day",
    "capabilities.quotaLavieMonthlyTokens":
      "Lavie tokens per workspace per month",
    "capabilities.featureChatStickers": "Stickers in messages and room chat",
    "capabilities.featureInstantStudyRooms": "Instant study rooms",
    "capabilities.featureInAppNotifications": "In-app notifications",
    "capabilities.featureAvailabilityPolls": "Availability polls",
    "capabilities.quotaMembers": "Workspace members",
    "capabilities.quotaActiveClasses": "Active classes",
    "capabilities.quotaInviteCreations": "Invitation creations per hour",
    "capabilities.quotaActiveAvailabilityPolls": "Active availability polls",
    "capabilities.quotaAvailabilityPollRangeDays": "Maximum days per poll",
    "capabilities.quotaAvailabilityPollSlots": "Maximum slots per poll",
    "capabilities.quotaAvailabilityPollParticipants":
      "Maximum participants per poll",
    "capabilities.quotaAvailabilityPollCreations": "Poll creations per hour",
    "capabilities.quotaAvailabilityPollCapabilityCreations":
      "Poll link creations per hour",
    "capabilities.quotaActiveStudyMeetings": "Active study meetings",
    "capabilities.quotaStudyMeetingCreations":
      "Study meeting creations per hour",
    "capabilities.quotaMessages": "Messages per workspace",
    "capabilities.quotaMessageSends": "Message sends per hour",
    "capabilities.quotaFiles": "Files per workspace",
    "capabilities.quotaFileBytes": "Total file bytes",
    "capabilities.quotaSingleFileBytes": "Bytes per file",
    "capabilities.quotaFileUploadIntents": "Upload intents per hour",
    "capabilities.quotaActiveMediaSpaces": "Active media spaces",
    "capabilities.quotaMediaParticipantsPerSpace":
      "Participants per media space",
    "capabilities.quotaActiveMediaParticipants": "Active media participants",
    "capabilities.quotaMediaSpaceStarts": "Media-space starts per hour",
    "capabilities.quotaWhiteboardConnections":
      "Whiteboard connections per workspace",
    "capabilities.quotaWhiteboardDocuments":
      "Whiteboard documents per workspace",
    "capabilities.quotaWhiteboardOperations":
      "Whiteboard operations per minute",
    "capabilities.quotaWhiteboardStorageBytes":
      "Total whiteboard storage bytes",
    "capabilities.quotaCodeSnippetsPerMember": "Code snippets per member",
    "capabilities.quotaCodeStorageBytes":
      "Total code storage bytes per workspace",
    "capabilities.quotaUsage": "{used}/{limit} used",
    "capabilities.quotaRemaining": "{remaining} remaining",
    "capabilities.quotaReset": "Resets at {date}",
    "capabilities.readonlyDescription":
      "Only organization administrators can change these values.",
    "capabilities.featuresLegend": "Feature controls",
    "capabilities.quotasLegend": "Workspace limits",
    "capabilities.quotaValidation":
      "The quota must be a whole number greater than or equal to 1.",
    "capabilities.updateAction": "Save features and quotas",
    "capabilities.updating": "Saving...",
    "capabilities.updateSuccess": "Features and quotas updated.",
    "capabilities.draftSaved":
      "This configuration draft is kept in this tab until you save or reload it.",
    "capabilities.updateError":
      "The configuration could not be updated. Check the connection and retry.",
    "capabilities.updateInvalid":
      "A value is outside the safe range accepted by the server.",
    "capabilities.updateForbidden":
      "Your current session can no longer manage workspace features.",
    "capabilities.updateConflict":
      "The configuration changed elsewhere. Load the latest version before saving again.",
    "capabilities.reloadLatest": "Load latest configuration",
    "capabilities.reasonLoading":
      "Capabilities are being checked; this action is temporarily locked.",
    "capabilities.reasonUnavailable":
      "The server capability could not be verified, so this action is safely locked.",
    "capabilities.reasonFeatureDisabled":
      "This feature is disabled for the active workspace.",
    "capabilities.reasonQuotaExhausted":
      "The workspace has exhausted the quota for this action.",
    "capabilities.reasonRateLimited":
      "The current action window is full. Try again later.",
    "capabilities.operationCreateClass": "Create class",
    "capabilities.operationActivateClass": "Activate class",
    "capabilities.operationRestoreClass": "Restore active class",
    "capabilities.operationCreateClassInvite": "Create class invitation link",
    "capabilities.operationJoinClass": "Join with a class invitation",
    "capabilities.operationAcceptInvitation": "Accept workspace invitation",
    "capabilities.operationCreateConversation": "Create conversation",
    "audit.backToWorkspace": "← Back to workspace",
    "audit.kicker": "Workspace security",
    "audit.title": "Activity audit log",
    "audit.description":
      "Immutable history helps administrators trace sensitive actions by request and resource.",
    "audit.refresh": "Refresh",
    "audit.forbiddenTitle": "Audit history is restricted to administrators",
    "audit.forbiddenDescription":
      "The current session does not have audit.view in the active workspace.",
    "audit.filterTitle": "Audit filters",
    "audit.filterDescription":
      "Narrow results by time, action, resource or outcome. Times use the device timezone.",
    "audit.occurredFromLabel": "Occurred from",
    "audit.occurredToLabel": "Occurred before",
    "audit.actionFilterLabel": "Action",
    "audit.actionAll": "All actions",
    "audit.outcomeFilterLabel": "Outcome",
    "audit.outcomeAll": "All outcomes",
    "audit.outcomeSucceeded": "Succeeded",
    "audit.outcomeDenied": "Denied",
    "audit.outcomeFailed": "Failed",
    "audit.resourceTypeLabel": "Resource type",
    "audit.resourceTypeHint":
      "Examples: tenant, class, class_enrollment or class_member.",
    "audit.resourceIDLabel": "Resource ID",
    "audit.resourceIDHint":
      "Enter a UUID together with its resource type to find one object.",
    "audit.applyFilters": "Apply filters",
    "audit.clearFilters": "Clear filters",
    "audit.timeRangeError":
      "The time range is invalid; the start must be earlier than the end.",
    "audit.resourceTypeError":
      "Resource type must start with a lowercase letter and contain only letters, numbers, underscores or dots.",
    "audit.resourceIDNeedsType":
      "Enter a resource type before filtering by its ID.",
    "audit.resourceIDError": "Resource ID must be a valid UUID.",
    "audit.resultsTitle": "Audit events",
    "audit.resultsDescription":
      "Newest events appear first and always remain inside the active workspace.",
    "audit.loadedCount": "{count} events loaded",
    "audit.loading": "Loading activity audit history",
    "audit.errorTitle": "Audit history unavailable",
    "audit.errorDescription":
      "Check the connection or current access, then try again.",
    "audit.refreshError":
      "Refresh failed. Previously loaded events may no longer be current.",
    "audit.emptyTitle": "No audit events yet",
    "audit.emptyDescription":
      "Security-sensitive administrative actions will appear after they are recorded.",
    "audit.filteredEmptyTitle": "No events match these filters",
    "audit.filteredEmptyDescription":
      "Expand the time range or clear one or more filters.",
    "audit.tableCaption": "Workspace audit event list",
    "audit.timeColumn": "Time",
    "audit.actorColumn": "Actor",
    "audit.actionColumn": "Action",
    "audit.resourceColumn": "Resource",
    "audit.outcomeColumn": "Outcome",
    "audit.requestIDColumn": "Request ID",
    "audit.systemActor": "System",
    "audit.unknownActor": "Unavailable user",
    "audit.resourceUnavailable": "No ID",
    "audit.loadMore": "Load more events",
    "audit.loadingMore": "Loading more...",
    "audit.loadMoreError":
      "The next page could not be loaded. Current events remain available.",
    "audit.resource.tenant": "Workspace",
    "audit.resource.membershipInvitation": "Member invitation",
    "audit.resource.class": "Class",
    "audit.resource.classEnrollment": "Class enrollment",
    "audit.resource.classInviteCode": "Class invitation code",
    "audit.resource.classMember": "Class member",
    "audit.resource.classSession": "Class session",
    "audit.resource.availabilityPoll": "Availability poll",
    "audit.resource.studyMeeting": "Study meeting",
    "audit.resource.tenantFeatureControl": "Workspace feature controls",
    "audit.resource.ssoConnection": "SSO connection",
    "audit.resource.ssoDomain": "SSO domain",
    "audit.action.ssoConnectionCreate": "Create SSO connection",
    "audit.action.ssoConnectionUpdate": "Update SSO connection",
    "audit.action.ssoDomainCreate": "Register SSO domain",
    "audit.action.ssoDomainRotate": "Rotate SSO domain challenge",
    "audit.action.ssoDomainVerify": "Verify SSO domain",
    "audit.action.ssoDomainDisable": "Disable SSO domain",
    "audit.action.tenantCreate": "Create workspace",
    "audit.action.tenantUpdate": "Update workspace",
    "audit.action.tenantArchive": "Archive workspace",
    "audit.action.tenantSwitch": "Switch active workspace",
    "audit.action.tenantFeatureControlUpdate":
      "Update workspace features and quotas",
    "audit.action.membershipInvitationCreate": "Create member invitation",
    "audit.action.membershipInvitationRevoke": "Revoke member invitation",
    "audit.action.membershipInvitationAccept": "Accept member invitation",
    "audit.action.membershipInvitationExpire": "Expire member invitation",
    "audit.action.classCreate": "Create class",
    "audit.action.classUpdate": "Update class",
    "audit.action.classArchive": "Archive class",
    "audit.action.classRestore": "Restore class",
    "audit.action.classTransferOwnership": "Transfer class ownership",
    "audit.action.classEnrollmentEnroll": "Enroll class member",
    "audit.action.classEnrollmentSuspend": "Suspend class member",
    "audit.action.classEnrollmentRemove": "Remove class member",
    "audit.action.classEnrollmentJoin": "Join class",
    "audit.action.classEnrollmentLeave": "Leave class",
    "audit.action.classEnrollmentUpdateRole": "Update class role",
    "audit.action.classRosterBulk": "Bulk roster change",
    "audit.action.classInviteCodeCreate": "Create class invitation code",
    "audit.action.classInviteCodeRevoke": "Revoke class invitation code",
    "audit.action.classInviteCodeExpire": "Expire class invitation code",
    "audit.action.classInviteCodeExhaust": "Exhaust class invitation code",
    "audit.action.classSessionCreate": "Create class session",
    "audit.action.classSessionUpdate": "Update class session",
    "audit.action.classSessionCancel": "Cancel class session",
    "audit.action.classSessionAudienceReplace":
      "Replace class session audience",
    "audit.action.classSessionRsvpRespond": "Respond to class session",
    "audit.action.availabilityPollCreate": "Create availability poll",
    "audit.action.availabilityPollUpdate": "Update availability poll",
    "audit.action.availabilityPollOpen": "Open availability poll",
    "audit.action.availabilityPollClose": "Close availability poll",
    "audit.action.availabilityPollReopen": "Reopen availability poll",
    "audit.action.availabilityPollCancel": "Cancel availability poll",
    "audit.action.availabilityPollRespond": "Respond to availability poll",
    "audit.action.availabilityPollShare": "Share availability poll",
    "audit.action.availabilityPollRevoke": "Revoke availability poll link",
    "audit.action.availabilityPollFinalize": "Finalize availability poll",
    "audit.action.studyMeetingCreate": "Create study meeting",
    "audit.action.studyMeetingUpdate": "Update study meeting",
    "audit.action.studyMeetingCancel": "Cancel study meeting",
    "invitation.adminTitle": "Member invitations",
    "invitation.adminDescription":
      "Invite members to the workspace with an expiring one-time link.",
    "invitation.createAction": "Invite member",
    "invitation.createTitle": "Create member invitation",
    "invitation.createDescription":
      "Choose an email and role. The acceptance link is shown only after creation.",
    "invitation.emailLabel": "Invitee email",
    "invitation.emailValidation": "Enter a valid email address.",
    "invitation.roleLabel": "Workspace role",
    "invitation.createConfirmAction": "Create invitation",
    "invitation.creating": "Creating invitation...",
    "invitation.createSuccess":
      "Invitation created. Copy the link before closing this dialog.",
    "invitation.acceptURLLabel": "One-time acceptance link",
    "invitation.copyAction": "Copy link",
    "invitation.copySuccess": "Link copied.",
    "invitation.copyManual":
      "Automatic copy is unavailable. The link is selected so you can copy it manually.",
    "invitation.listLoading": "Loading member invitations",
    "invitation.listEmptyTitle": "No invitations yet",
    "invitation.listEmptyDescription":
      "Create the first invitation to add a teacher, student, or guest to this workspace.",
    "invitation.listErrorTitle": "Invitations unavailable",
    "invitation.listErrorDescription":
      "Check the connection and retry loading the invitation list.",
    "invitation.listForbiddenTitle": "You can no longer view invitations",
    "invitation.listForbiddenDescription":
      "The current session cannot manage members in this workspace.",
    "invitation.statusPending": "Pending",
    "invitation.statusAccepted": "Accepted",
    "invitation.statusRevoked": "Revoked",
    "invitation.statusExpired": "Expired",
    "invitation.expiresLabel": "Expires:",
    "invitation.revokeAction": "Revoke",
    "invitation.revokeFor": "Revoke invitation for {email}",
    "invitation.revokeConfirmTitle": "Revoke invitation?",
    "invitation.revokeConfirmDescription":
      "The link issued to {email} cannot be used after it is revoked.",
    "invitation.revokeConfirmAction": "Confirm revoke",
    "invitation.revoking": "Revoking...",
    "invitation.revokeSuccess": "Invitation for {email} revoked.",
    "invitation.cancelAction": "Cancel",
    "invitation.dialogCloseLabel": "Close invitation dialog",
    "invitation.mutationForbidden":
      "You no longer have permission to perform this action.",
    "invitation.mutationConflict":
      "The invitation changed or this email already has a pending invitation. Reload the list.",
    "invitation.mutationRateLimited":
      "Too many invitations were created recently. Try again later.",
    "invitation.mutationError":
      "The invitation action could not be completed. Try again.",
    "invitation.mutationRecentAuth":
      "Confirm it's you (within the last 10 minutes) before managing invitations.",
    "invitation.publicTitle": "Workspace invitation",
    "invitation.publicLoading": "Checking invitation",
    "invitation.publicWorkspaceLabel": "Workspace",
    "invitation.publicEmailLabel": "Invited email",
    "invitation.publicCheckingSession": "Checking sign-in status...",
    "invitation.publicSignInDescription":
      "Sign in with the matching account before accepting this invitation.",
    "invitation.publicSignInAction": "Sign in to TutorHub",
    "invitation.publicReopenLink":
      "For security, reopen the invitation link after signing in.",
    "invitation.publicAcceptAction": "Accept invitation",
    "invitation.publicAccepting": "Accepting...",
    "invitation.publicRetryAccept": "Retry acceptance",
    "invitation.publicSwitchAction": "Switch to this workspace",
    "invitation.publicUseAnotherAccount": "Use another account",
    "invitation.publicMismatch":
      "The signed-in account does not match this invitation's email.",
    "invitation.publicSessionExpired":
      "Your session expired. Sign in, then reopen the invitation link.",
    "invitation.publicAcceptedSessionExpired":
      "Your session expired. Sign in again to choose the workspace you joined.",
    "invitation.publicAcceptError":
      "The invitation could not be accepted. Try again.",
    "invitation.publicUnavailableTitle": "Invitation unavailable",
    "invitation.publicUnavailableDescription":
      "The link is invalid, expired, already used, or revoked.",
    "invitation.publicLoadErrorTitle": "Invitation check unavailable",
    "invitation.publicLoadErrorDescription":
      "Check the connection and retry loading the invitation.",
    "invitation.publicOfflineDescription":
      "Connect to the internet to check and accept this invitation.",
    "invitation.publicAcceptedTitle": "Workspace joined",
    "invitation.publicAcceptedDescription":
      "Your account was added to {tenant}. Continue to TutorHub and select this workspace.",
    "invitation.publicWorkspaceFallback": "the invited workspace",
    "invitation.publicContinueAction": "Continue to TutorHub",
    "accountLink.kicker": "Account linking",
    "accountLink.title": "Link {provider} to your TutorHub account",
    "accountLink.providerFacebook": "Facebook",
    "accountLink.providerGoogle": "Google",
    "accountLink.providerMicrosoft": "Microsoft",
    "accountLink.providerOidc": "single sign-on (SSO)",
    "accountLink.loading": "Checking the linking request",
    "accountLink.existing":
      "The email {email} already has a TutorHub account. Sign in to that account to link {provider}.",
    "accountLink.expiresIn": "This request expires in {time}.",
    "accountLink.unavailableTitle": "This linking request is no longer valid",
    "accountLink.unavailableDescription":
      "It may have expired, been used or been cancelled. Sign in again to start over.",
    "accountLink.backToSignIn": "Back to sign-in",
    "accountLink.loadErrorTitle": "We couldn't check the linking request",
    "accountLink.loadErrorDescription":
      "The connection to TutorHub was interrupted. Check your network and try again.",
    "accountLink.checkingSession": "Checking your session...",
    "accountLink.signInHeading": "Sign in to your existing TutorHub account",
    "accountLink.signInDescription":
      "Use a method you already set up for this account. {provider} is linked only after you confirm.",
    "accountLink.providersLoading": "Loading sign-in options",
    "accountLink.providersErrorTitle": "We couldn't load the sign-in options",
    "accountLink.confirmHeading": "Confirm linking",
    "accountLink.currentAccount": "Signed-in account",
    "accountLink.confirmDescription":
      "After linking you can sign in to TutorHub with {provider}. Other devices signed in to this account will be signed out.",
    "accountLink.confirm": "Link {provider}",
    "accountLink.confirming": "Linking...",
    "accountLink.cancel": "Cancel",
    "accountLink.cancelling": "Cancelling...",
    "accountLink.mismatch":
      "You're signed in to a different account than the one this linking request belongs to. Sign out, then sign in to the right account.",
    "accountLink.signOut": "Sign out",
    "accountLink.assuranceRequired":
      "This account requires stronger authentication before linking. Sign in with the security method set up for it, then try again.",
    "accountLink.sessionExpired":
      "Your session has expired. Sign in again to continue linking.",
    "accountLink.conflict":
      "Your session just changed somewhere else. Refresh it and try again.",
    "accountLink.refreshSession": "Refresh session",
    "accountLink.rateLimited":
      "Too many attempts. Please wait a moment and try again.",
    "accountLink.rateLimitedWait":
      "Too many attempts. Please try again in {seconds} seconds.",
    "accountLink.busy": "TutorHub is busy right now. Please try again shortly.",
    "accountLink.networkError":
      "Couldn't reach TutorHub. Check your network and try again.",
    "accountLink.actionError": "That didn't work. Please try again.",
    "accountLink.retry": "Try again",
    "accountLink.retryWait": "Try again ({seconds}s)",
    "completeRegistration.kicker": "Finish signing up",
    "completeRegistration.title": "Finish signing up with {provider}",
    "completeRegistration.providerFacebook": "Facebook",
    "completeRegistration.providerMicrosoft": "Microsoft",
    "completeRegistration.loading": "Checking your sign-up request",
    "completeRegistration.lead":
      "{provider} confirmed it's you. Verify an email address to finish your TutorHub account.",
    "completeRegistration.hint": "Suggested by {provider}: {email}",
    "completeRegistration.expiresIn": "This request expires in {time}.",
    "completeRegistration.unavailableTitle":
      "This sign-up request is no longer valid",
    "completeRegistration.unavailableDescription":
      "It may have expired, been used, or been cancelled. Sign in with {provider} again to start over.",
    "completeRegistration.backToSignIn": "Back to sign-in",
    "completeRegistration.loadErrorTitle":
      "We couldn't check the sign-up request",
    "completeRegistration.loadErrorDescription":
      "Check your connection and try again.",
    "completeRegistration.retry": "Try again",
    "completeRegistration.signupDisabledNotice":
      "New accounts can't be created right now. You can still use the email of an existing TutorHub account to link it.",
    "completeRegistration.emailHeading": "Step 1: Verify your email",
    "completeRegistration.emailLabel": "Email address",
    "completeRegistration.emailHelp":
      "We'll send a 6-digit code to this email. If it already has a TutorHub account, we'll guide you through linking it.",
    "completeRegistration.sendCode": "Send code",
    "completeRegistration.sendingCode": "Sending...",
    "completeRegistration.errorEmail": "Please enter a valid email address.",
    "completeRegistration.codeHeading": "Step 2: Enter the verification code",
    "completeRegistration.codeSent":
      "If the address is valid, a 6-digit code has been sent to {email}. It's valid for {minutes} minutes.",
    "completeRegistration.changeEmail": "Change email",
    "completeRegistration.otpLabel": "Verification code",
    "completeRegistration.otpHelp": "The code has 6 digits.",
    "completeRegistration.errorOtp": "Please enter the 6-digit code.",
    "completeRegistration.codeExpired":
      "The code has expired. Select Resend code to get a new one.",
    "completeRegistration.resend": "Resend code",
    "completeRegistration.resendWait": "Resend in {seconds}s",
    "completeRegistration.codeInvalid":
      "The code is incorrect or has expired. Check it or request a new one.",
    "completeRegistration.termsLead": "I have read and agree to the ",
    "completeRegistration.userAgreement": "User Agreement",
    "completeRegistration.termsJoin": " and ",
    "completeRegistration.privacyPolicy": "Privacy Policy",
    "completeRegistration.errorTerms":
      "You must agree to the User Agreement and Privacy Policy.",
    "completeRegistration.termsChanged":
      "The terms have just been updated. Please review them and agree again.",
    "completeRegistration.termsUnavailable":
      "We couldn't load the current terms version. Please try again.",
    "completeRegistration.keepSignedIn": "Keep me signed in",
    "completeRegistration.keepSignedInHint":
      "Stay signed in on this device for up to 30 days. The server decides the final session length.",
    "completeRegistration.submit": "Finish sign-up",
    "completeRegistration.submitting": "Finishing...",
    "completeRegistration.submitWait": "Try again in {seconds}s",
    "completeRegistration.cancel": "Cancel sign-up",
    "completeRegistration.cancelling": "Cancelling...",
    "completeRegistration.signupDisabled":
      "New accounts can't be created with Facebook right now. Use the email of an existing TutorHub account or contact your administrator.",
    "completeRegistration.signupUnavailable":
      "We couldn't finish signing up with this email. Try another email or sign in with the method you used before.",
    "completeRegistration.conflict":
      "The request changed while we were processing it. Please try again.",
    "completeRegistration.rateLimited":
      "Too many attempts. Please wait a moment and try again.",
    "completeRegistration.rateLimitedWait":
      "Too many attempts. Please try again in {seconds} seconds.",
    "completeRegistration.busy":
      "TutorHub is busy right now. Please try again shortly.",
    "completeRegistration.networkError":
      "Couldn't reach TutorHub. Check your connection and try again.",
    "completeRegistration.actionError":
      "Something went wrong. Please try again.",
    "completeRegistration.sessionError":
      "Your account is ready, but we couldn't load your session yet.",
    "completeRegistration.ssoRequired":
      "This email address belongs to a school that requires school SSO, so it can't be used here. Enter a different personal email address, or cancel this sign-up and choose “Sign in with school SSO” on the sign-in page.",
    "completeRegistration.ssoRequiredAction": "Cancel and go to sign-in",
    "dataDeletion.kicker": "Privacy",
    "dataDeletion.title": "Facebook data deletion status",
    "dataDeletion.loading": "Checking the confirmation code",
    "dataDeletion.codeLabel": "Confirmation code",
    "dataDeletion.statusLabel": "Status",
    "dataDeletion.receivedTitle": "Received",
    "dataDeletion.receivedDescription":
      "TutorHub has received the deletion request and is processing it.",
    "dataDeletion.completedTitle": "Completed",
    "dataDeletion.completedDescription":
      "The data TutorHub received from Facebook for this request has been deleted.",
    "dataDeletion.notFoundTitle": "Code not found",
    "dataDeletion.notFoundDescription":
      "The confirmation code is incorrect or no longer kept. Check the link you received from Facebook.",
    "dataDeletion.errorTitle": "We couldn't check the status",
    "dataDeletion.errorDescription": "Check your connection and try again.",
    "dataDeletion.rateLimited":
      "Too many checks. Please wait a moment and try again.",
    "dataDeletion.rateLimitedWait":
      "Too many checks. Please try again in {seconds} seconds.",
    "dataDeletion.busy":
      "TutorHub is busy right now. Please try again shortly.",
    "dataDeletion.retry": "Try again",
    "dataDeletion.guideTitle": "How to request deletion",
    "dataDeletion.guideFacebookTitle":
      "Delete the data TutorHub received from Facebook",
    "dataDeletion.guideFacebook":
      "On Facebook, open Settings & privacy → Settings → Apps and websites, select TutorHub, then choose Remove and request deletion. Facebook sends the request to TutorHub and gives you a confirmation code you can check on this page.",
    "dataDeletion.guideFacebookEffect":
      "TutorHub deletes the identifier and profile details Facebook provided and signs out sessions that used Facebook. Your TutorHub account and the email you verified yourself are kept; you can sign in again with that email.",
    "dataDeletion.guideAccountTitle": "Delete your TutorHub account",
    "dataDeletion.guideAccount":
      "To delete your whole TutorHub account and the data you provided, send a request through the contact channel listed in the Privacy Policy.",
    "dataDeletion.guideNote":
      "This page only shows the request status. It never shows personal data.",
    "dataDeletion.backToSignIn": "Back to sign-in",
    "classInvitation.title": "Join a class",
    "classInvitation.description":
      "This secure link lets you join a class in your active workspace.",
    "classInvitation.checkingSession": "Checking sign-in status",
    "classInvitation.signInDescription":
      "Sign in before joining. For security, reopen this link after sign-in.",
    "classInvitation.signInAction": "Sign in to TutorHub",
    "classInvitation.reopenLink":
      "TutorHub does not store the invite token or place it in the sign-in URL.",
    "classInvitation.workspaceRequired":
      "Select the matching workspace, then reopen the invitation link.",
    "classInvitation.joinAction": "Join class",
    "classInvitation.joining": "Joining...",
    "classInvitation.retryJoin": "Retry joining",
    "classInvitation.openDialog": "Join with a code",
    "classInvitation.closeDialog": "Close the join-class form",
    "classInvitation.tokenLabel": "Join code or link",
    "classInvitation.tokenHint":
      "Paste a code beginning with thciv1_ or a TutorHub link whose fragment contains #token. The code is sent only in the request body and is never stored by the browser.",
    "classInvitation.tokenPlaceholder": "thciv1_… or a join link",
    "classInvitation.tokenValidation": "Enter a valid join code or link.",
    "classInvitation.joinedSuccess": "You joined {title}.",
    "classInvitation.openJoinedClass": "Open the joined class",
    "classInvitation.sessionExpired":
      "Your session expired. Sign in, then reopen the link.",
    "classInvitation.forbidden":
      "Your current workspace does not allow this invitation.",
    "classInvitation.rateLimited":
      "Too many attempts were made. Wait a moment and retry.",
    "classInvitation.joinError":
      "The class could not be joined. Check the connection and retry.",
    "classInvitation.unavailableTitle": "Class invitation unavailable",
    "classInvitation.unavailableDescription":
      "The link is invalid, expired, revoked, exhausted, or the class is no longer active.",
    "classInvitation.offlineDescription":
      "Connect to the internet to check and join the class.",
    "classRoster.title": "Class roster",
    "classRoster.description":
      "Find members, review roles, and manage permissions within this class.",
    "classRoster.loadedCount": "{count} members loaded",
    "classRoster.archivedNotice":
      "This class is archived: the roster remains readable, but all changes are locked.",
    "classRoster.searchLabel": "Find a member",
    "classRoster.searchPlaceholder": "Display name or email",
    "classRoster.searchAction": "Search",
    "classRoster.statusFilter": "Filter by status",
    "classRoster.statusAll": "All statuses",
    "classRoster.statusInvited": "Invited",
    "classRoster.statusActive": "Active",
    "classRoster.statusSuspended": "Suspended",
    "classRoster.statusLeft": "Left",
    "classRoster.statusRemoved": "Removed",
    "classRoster.roleOwner": "Owner",
    "classRoster.roleCoTeacher": "Co-teacher",
    "classRoster.roleTeachingAssistant": "Teaching assistant",
    "classRoster.roleStudent": "Student",
    "classRoster.loading": "Loading class roster",
    "classRoster.errorTitle": "Class roster unavailable",
    "classRoster.errorDescription":
      "Retry the request; previously loaded data is never used to decide permissions.",
    "classRoster.forbiddenTitle": "You can no longer view this roster",
    "classRoster.forbiddenDescription":
      "Your enrollment-management access has changed.",
    "classRoster.pinnedOwner": "Pinned class owner",
    "classRoster.emptyTitle": "No enrollment-backed members",
    "classRoster.emptyDescription":
      "The owner is shown separately; add a learner or create a join link.",
    "classRoster.filteredEmptyDescription":
      "No members match the current search and status filter.",
    "classRoster.bulkTitle": "Bulk actions",
    "classRoster.selectedCount": "{count}/50 selected",
    "classRoster.bulkActionLabel": "Choose a bulk action",
    "classRoster.assignCoTeacher": "Assign co-teacher",
    "classRoster.assignTeachingAssistant": "Assign teaching assistant",
    "classRoster.assignStudent": "Assign student",
    "classRoster.suspendAction": "Suspend",
    "classRoster.removeAction": "Remove from class",
    "classRoster.applyBulk": "Apply",
    "classRoster.selectionLimit": "The 50-member operation limit is reached.",
    "classRoster.selectColumn": "Select",
    "classRoster.memberColumn": "Member",
    "classRoster.roleColumn": "Class role",
    "classRoster.statusColumn": "Status",
    "classRoster.actionsColumn": "Actions",
    "classRoster.selectMember": "Select {name}",
    "classRoster.changeRoleFor": "Change the class role for {name}",
    "classRoster.noActions": "No valid actions",
    "classRoster.loadMore": "Load more",
    "classRoster.loadingMore": "Loading more...",
    "classRoster.loadMoreError": "The next page could not be loaded.",
    "classRoster.confirmTitle": "Confirm roster change",
    "classRoster.confirmSingle": "Apply “{action}” to {name}?",
    "classRoster.confirmBulk": "Apply “{action}” to {count} members?",
    "classRoster.confirmAction": "Confirm",
    "classRoster.cancelAction": "Cancel",
    "classRoster.closeDialog": "Close roster confirmation",
    "classRoster.applying": "Applying...",
    "classRoster.roleUpdated": "The class role was updated.",
    "classRoster.unchanged": "The role already matched the requested value.",
    "classRoster.bulkResult":
      "Result: {updated} updated, {unchanged} unchanged, {failed} failed.",
    "classRoster.mutationForbidden":
      "You can no longer make this roster change.",
    "classRoster.mutationNotFound":
      "The member is no longer available in this class scope.",
    "classRoster.mutationConflict":
      "The role or enrollment state changed. The roster will be refreshed.",
    "classRoster.mutationError":
      "The action could not be completed. The roster will refresh before a retry.",
    "classEnrollment.title": "Members and invite links",
    "classEnrollment.description":
      "Add an existing workspace member or create a bounded class join link.",
    "classEnrollment.inactiveDescription":
      "Activate the class before adding learners or creating a new link.",
    "classEnrollment.directTitle": "Add a learner directly",
    "classEnrollment.directDescription":
      "Enter the email of an active member in this workspace.",
    "classEnrollment.emailLabel": "Member email",
    "classEnrollment.emailValidation": "Enter a valid email address.",
    "classEnrollment.enrollAction": "Add to class",
    "classEnrollment.enrolling": "Adding...",
    "classEnrollment.enrollSuccess": "The learner was added to the class.",
    "classEnrollment.inviteTitle": "Join links",
    "classEnrollment.inviteDescription":
      "Every link has a finite lifetime and usage limit.",
    "classEnrollment.createAction": "Create link",
    "classEnrollment.createTitle": "Create a class join link",
    "classEnrollment.createDescription":
      "TutorHub shows the complete link only once after creation.",
    "classEnrollment.ttlLabel": "Lifetime",
    "classEnrollment.ttlOneDay": "1 day",
    "classEnrollment.ttlSevenDays": "7 days",
    "classEnrollment.ttlThirtyDays": "30 days",
    "classEnrollment.usageLabel": "Maximum uses",
    "classEnrollment.usageValidation":
      "The usage limit must be between 1 and 1,000.",
    "classEnrollment.createConfirm": "Create link",
    "classEnrollment.creating": "Creating...",
    "classEnrollment.createSuccess":
      "The link is ready. Copy it before closing this dialog.",
    "classEnrollment.linkLabel": "Class join link (shown only this time)",
    "classEnrollment.copyAction": "Copy link",
    "classEnrollment.copySuccess": "Link copied.",
    "classEnrollment.copyManual":
      "Automatic copy is unavailable. The link is selected for manual copy.",
    "classEnrollment.listLoading": "Loading invite codes",
    "classEnrollment.listEmptyTitle": "No class join links",
    "classEnrollment.listEmptyDescription":
      "Create the first link when learners need to join this class.",
    "classEnrollment.listErrorTitle": "Invite codes unavailable",
    "classEnrollment.listErrorDescription":
      "Check the connection or your access, then retry.",
    "classEnrollment.listForbiddenTitle": "You can no longer manage this class",
    "classEnrollment.listForbiddenDescription":
      "Your class enrollment-management access changed.",
    "classEnrollment.statusActive": "Active",
    "classEnrollment.statusExhausted": "Exhausted",
    "classEnrollment.statusExpired": "Expired",
    "classEnrollment.statusRevoked": "Revoked",
    "classEnrollment.usageCount": "{used}/{limit} uses consumed",
    "classEnrollment.expiresLabel": "Expires:",
    "classEnrollment.revokeAction": "Revoke",
    "classEnrollment.revokeCodeAction": "Revoke link expiring at {expires}",
    "classEnrollment.revokeConfirmTitle": "Revoke this link?",
    "classEnrollment.revokeConfirmDescription":
      "Learners who have not joined will no longer be able to use it.",
    "classEnrollment.revokeConfirm": "Confirm revoke",
    "classEnrollment.revoking": "Revoking...",
    "classEnrollment.revokeSuccess": "The class join link was revoked.",
    "classEnrollment.cancelAction": "Cancel",
    "classEnrollment.closeDialog": "Close class invitation dialog",
    "classEnrollment.mutationForbidden":
      "You can no longer manage class enrollments.",
    "classEnrollment.mutationConflict":
      "The class, enrollment, or invite-code state changed. Reload and retry.",
    "classEnrollment.mutationNotFound":
      "The member or invite code was not found in this class.",
    "classEnrollment.mutationRateLimited":
      "Actions are being made too quickly. Wait, then retry.",
    "classEnrollment.mutationError":
      "The action could not be completed. Please retry.",
    "classEnrollment.leaveAction": "Leave class",
    "classEnrollment.leaveTitle": "Leave this class?",
    "classEnrollment.leaveDescription":
      "The class will disappear from your list. You will need an active link or a teacher to add you again.",
    "classEnrollment.leaveConfirm": "Confirm leave",
    "classEnrollment.leaving": "Leaving...",
    "classEnrollment.leaveForbidden":
      "You can no longer leave this class in the active workspace.",
    "classEnrollment.leaveNotFound":
      "Your active enrollment could not be found in this class.",
    "classEnrollment.leaveConflict":
      "Your enrollment state changed. Reload the class, then retry.",
    "classEnrollment.leaveError": "The class could not be left. Please retry.",
    "classroom.title": "Classrooms",
    "classroom.description":
      "Manage classes in the active workspace and open the details for each class.",
    "classroom.createAction": "Create class",
    "classroom.listTitle": "Class list",
    "classroom.listDescription":
      "Data is limited by the active workspace and current session permissions.",
    "classroom.loadingList": "Loading the class list",
    "classroom.loadingDetail": "Loading class information",
    "classroom.classCount": "{count} classes loaded",
    "classroom.statusFilterLabel": "Filter by status",
    "classroom.statusFilterAll": "All statuses",
    "classroom.loadMore": "Load more classes",
    "classroom.loadingMore": "Loading more...",
    "classroom.loadMoreError":
      "The next page could not be loaded. The current list is still available.",
    "classroom.createTitle": "Create a class",
    "classroom.createDescription":
      "The class starts as a draft in the current workspace.",
    "classroom.closeCreate": "Close the create-class form",
    "classroom.codeLabel": "Class code",
    "classroom.codePlaceholder": "Example: SEC101",
    "classroom.codeHelp": "Use 3–32 letters, numbers, hyphens, or underscores.",
    "classroom.titleLabel": "Class name",
    "classroom.titlePlaceholder": "e.g. Grade 11 - English (3)",
    "classroom.timezoneLabel": "Class timezone",
    "classroom.timezoneHelp":
      "Use an IANA timezone name, for example Asia/Ho_Chi_Minh.",
    "classroom.descriptionLabel": "Description",
    "classroom.descriptionPlaceholder":
      "Add a short note that helps members identify this class.",
    "classroom.codeError": "The class code format is invalid.",
    "classroom.titleError": "The class name must contain 1–200 characters.",
    "classroom.timezoneError": "Enter a valid IANA timezone.",
    "classroom.descriptionError":
      "The description cannot exceed 4,000 characters.",
    "classroom.duplicateCodeError":
      "This class code already exists in the workspace. Choose another code.",
    "classroom.createForbiddenError":
      "Your current role cannot create classes.",
    "classroom.createError": "We could not create the class. Try again.",
    "classroom.cancelAction": "Cancel",
    "classroom.creating": "Creating...",
    "classroom.createSubmit": "Create class",
    "classroom.emptyTitle": "This workspace has no classes",
    "classroom.emptyDescription":
      "The first class will appear here after it is created.",
    "classroom.emptyFilteredTitle": "No classes match this filter",
    "classroom.emptyFilteredDescription":
      "Choose another status to see the remaining classes in this workspace.",
    "classroom.createFirstAction": "Create the first class",
    "classroom.noDescription": "No description",
    "classroom.statusDraft": "Draft",
    "classroom.statusActive": "Active",
    "classroom.statusArchived": "Archived",
    "classroom.updatedShort": "Updated {date}",
    "classroom.backToList": "← Class list",
    "classFiles.title": "Class files",
    "classFiles.description":
      "Materials are scoped to the current workspace and class.",
    "classFiles.attachmentOnly": "Safe downloads only",
    "classFiles.uploadUnavailableTitle": "File uploads are temporarily off",
    "classFiles.uploadUnavailableDescription":
      "TutorHub is waiting for the safety-processing gate before enabling uploads for end users.",
    "classFiles.loadingAvailability": "Checking upload availability...",
    "classFiles.availabilityErrorTitle": "Upload availability is unknown",
    "classFiles.availabilityErrorDescription":
      "The file list remains safe; retry this check before starting a new upload.",
    "classFiles.chooseFile": "Choose a file",
    "classFiles.uploadAction": "Upload file",
    "classFiles.retryUpload": "Retry upload",
    "classFiles.uploading": "Uploading file...",
    "classFiles.uploadError":
      "This transfer could not finish. The selected file remains available to retry.",
    "classFiles.uploadedAwaitingProcessing":
      "The file was transferred and is waiting for safety checks.",
    "classFiles.clearTransfer": "Done",
    "classFiles.emptyTitle": "No class files yet",
    "classFiles.emptyDescription":
      "Ready files and transfers you are allowed to manage will appear here.",
    "classFiles.listLabel": "Class file list",
    "classFiles.downloadAction": "Download",
    "classFiles.downloading": "Preparing download...",
    "classFiles.downloadError":
      "A safe download could not be prepared. Try again.",
    "classFiles.loadMore": "Load more files",
    "classFiles.loadingMore": "Loading more...",
    "classFiles.loading": "Loading class files...",
    "classFiles.errorTitle": "Class files could not be loaded",
    "classFiles.errorDescription": "Check your connection and try again.",
    "classFiles.forbiddenTitle": "Class files are unavailable",
    "classFiles.forbiddenDescription":
      "The current session cannot view files in this class.",
    "classFiles.storageDisabledTitle": "Class materials are paused",
    "classFiles.storageDisabledDescription":
      "Class file storage is currently turned off in this environment.",
    "classFiles.status.pending": "Waiting for upload",
    "classFiles.status.uploaded": "Awaiting checks",
    "classFiles.status.processing": "Checking",
    "classFiles.status.ready": "Ready",
    "classFiles.status.rejected": "Not accepted",
    "classFiles.phase.idle": "Not started",
    "classFiles.phase.checksum": "Calculating checksum",
    "classFiles.phase.reserving": "Reserving securely",
    "classFiles.phase.uploading": "Transferring file",
    "classFiles.phase.finalizing": "Confirming transfer",
    "classFiles.phase.complete": "Transfer complete",
    "classroom.informationTitle": "Class information",
    "classroom.workspaceLabel": "Workspace",
    "classroom.ownerLabel": "Owner",
    "classroom.ownerYou": "You",
    "classroom.ownerMember": "Workspace member",
    "classroom.createdLabel": "Created",
    "classroom.updatedLabel": "Last updated",
    "classroom.archivedLabel": "Archived",
    "classroom.editTitle": "Edit class",
    "classroom.editDescription":
      "Update class information or activate a draft. Data versions protect concurrent changes.",
    "classroom.statusLabel": "Class status",
    "classroom.statusHelp":
      "Only active classes can issue live-classroom access.",
    "classroom.updateAction": "Save changes",
    "classroom.updating": "Saving...",
    "classroom.updateSuccess": "The class was updated.",
    "classroom.updateConflict":
      "This class changed elsewhere. Load the latest version before continuing.",
    "classroom.updateForbidden": "Your current session cannot edit this class.",
    "classroom.updateError": "The class could not be updated. Try again.",
    "classroom.reloadLatest": "Load latest version",
    "classroom.archiveTitle": "Archive class",
    "classroom.archiveDescription":
      "Close the class to new activity while preserving its roster and history.",
    "classroom.archiveAction": "Archive class",
    "classroom.archiveCloseLabel": "Close class archive confirmation",
    "classroom.archiveConfirmTitle": "Confirm class archive",
    "classroom.archiveConfirmDescription":
      "You are about to archive {name}. Members will no longer be able to enter a new room.",
    "classroom.archiveWarning":
      "New invite codes and LiveKit access remain closed until the class is restored.",
    "classroom.archiveConfirmAction": "Confirm archive",
    "classroom.archiving": "Archiving...",
    "classroom.archiveError": "The class could not be archived. Try again.",
    "classroom.restoreTitle": "Restore class",
    "classroom.restoreDescription":
      "Reopen an archived class so it can be edited and activated again.",
    "classroom.restoreAction": "Restore class",
    "classroom.restoreCloseLabel": "Close class restore confirmation",
    "classroom.restoreConfirmTitle": "Confirm class restore",
    "classroom.restoreConfirmDescription":
      "You are about to restore {name} to its pre-archive state.",
    "classroom.restoreWarning":
      "Room access only reopens when the restored class is active.",
    "classroom.restoreConfirmAction": "Confirm restore",
    "classroom.restoring": "Restoring...",
    "classroom.restoreError": "The class could not be restored. Try again.",
    "classroom.lifecycleConflict":
      "The class status changed. Load the latest version.",
    "classroom.lifecycleForbidden":
      "Only the class owner or a workspace administrator can do this.",
    "classroom.forbiddenTitle": "You cannot view these classes",
    "classroom.forbiddenDescription":
      "Access is determined by your membership in the active workspace.",
    "classroom.notFoundTitle": "Class not found",
    "classroom.notFoundDescription":
      "The class does not exist or is outside the active workspace.",
    "classroom.errorTitle": "We could not load classroom data",
    "classroom.errorDescription":
      "Check the connection and retry. If this continues, review the Core API.",
    "classroom.joinRoomAction": "Join live classroom",
    "classroom.quickLaunch.start": "Start classroom",
    "classroom.quickLaunch.join": "Join classroom",
    "classroom.quickLaunch.sessionTitle": "{title} — Live session",
    "classroom.quickLaunch.noLiveSession":
      "The instructor hasn't opened a live room for this class yet.",
    "classroom.quickLaunch.schedulingUnavailable":
      "A live session can't be opened because class scheduling is currently unavailable in this workspace.",
    "classroom.saveAsDraftLabel": "Save as draft (do not activate yet)",
    "classroom.activateAction": "Activate class",
    "classroom.activateNowAction": "Activate class now",
    "classroom.activating": "Activating...",
    "classroom.activateError":
      "The class could not be activated. Please retry.",
    "classroom.activateQuotaError":
      "This workspace has reached its active class limit. Archive a class and try again.",
    "classroom.draftBannerTitle": "This class is still a draft",
    "classroom.draftBannerDescription":
      "Learners can't join and live rooms can't open until the class is activated.",
    "classroom.viewDetails": "View details",
    "classroom.tabsLabel": "Class sections",
    "classroom.tab.sessions": "Sessions",
    "classroom.tab.materials": "Materials",
    "classroom.tab.members": "Members",
    "classroom.tab.settings": "Settings",
    "classroom.filterAll": "All",
    "classroom.filterPinned": "Pinned",
    "classroom.searchLabel": "Search classes",
    "classroom.searchPlaceholder": "Search classes...",
    "classroom.searchClear": "Clear search",
    "classroom.searchEmptyTitle": "No matching classes",
    "classroom.searchEmptyDescription":
      "Try another keyword or clear the search.",
    "classroom.pinnedEmptyTitle": "No pinned classes yet",
    "classroom.pinnedEmptyDescription":
      "Open ⋯ on a class card and choose Pin to keep it at the top.",
    "classroom.quickActions": "Quick actions",
    "classroom.quickJoinClass": "Join a class with a code",
    "classroom.quickJoinPublic": "Join a public session",
    "classroom.quickCreatePublic": "Create a public session",
    "classroom.quickWorkspaceMembers": "Manage & invite workspace members",
    "classroom.quickUnavailable": "Not available in this workspace",
    "classroom.cardOptions": "Class options for {title}",
    "classroom.pin": "Pin",
    "classroom.unpin": "Unpin",
    "classroom.pinnedBadge": "Pinned",
    "classroom.inviteMembers": "Invite members",
    "classroom.openSettings": "Class settings",
    "classroom.yourRole": "Your role: {role}",
    "classroom.coverLabel": "Class cover",
    "classroom.coverChange": "Change cover",
    "classroom.coverDialogTitle": "Choose a class cover",
    "classroom.coverDialogDescription":
      "Covers are saved on this device and only shown to you.",
    "classroom.coverReset": "Use the default",
    "classroom.coverDone": "Done",
    "classroom.coverClose": "Close the cover picker",
    "classroom.cover.starry-night": "Starry night sky",
    "classroom.cover.pastel-dawn": "Pastel dawn",
    "classroom.cover.alpine-lake": "Alpine emerald lake",
    "classroom.cover.golden-horizon": "Golden horizon",
    "classroom.cover.misty-pine": "Misty pine forest",
    "classroom.cover.minimal-studio": "Minimal studio",
    "classroom.cover.coral-bay": "Coral bay",
    "classroom.cover.lilac-dusk": "Lilac dusk",
    "classroom.advancedOptions": "Advanced options",
    "classroom.codeAutoHint": "Generated from the class name: {code}",
    "classroom.railLabel": "Class at a glance",
    "classroom.railMembersCount": "{count} people",
    "classroom.railMembersCountMore": "{count}+ people",
    "classroom.railMembersOpen": "View all members",
    "classroom.railInvite": "Invite members to the class",
    "classroom.railMembersError": "Couldn't load the member list.",
    "classroom.railMembersEmpty": "No learners in this class yet.",
    "classroom.railInfo": "Class info",
    "classroom.railStatus": "Status",
    "classroom.railCode": "Class code",
    "classroom.copyCode": "Copy class code",
    "classroom.codeCopied": "Class code copied.",
    "classroom.codeCopyManual":
      "Clipboard access is unavailable; select the code and copy it manually.",
    "classroom.archivedBannerTitle": "This class is archived",
    "classroom.archivedBannerDescription":
      "The class is read-only. Restore it from Settings to teach again.",
    "classSession.title": "Class sessions",
    "classSession.description":
      "One-time class sessions shown in your preferred timezone.",
    "classSession.scheduleAction": "Schedule session",
    "classSession.loading": "Loading class sessions",
    "classSession.emptyTitle": "No sessions yet",
    "classSession.emptyDescription": "Scheduled sessions will appear here.",
    "classSession.loadErrorTitle": "Could not load class sessions",
    "classSession.loadErrorDescription":
      "Check your connection and try again. Cached rows are hidden when access changes.",
    "classSession.forbiddenTitle": "You cannot view this class schedule",
    "classSession.forbiddenDescription":
      "Only active class members can view sessions.",
    "classSession.notFoundTitle": "Class schedule not found",
    "classSession.notFoundDescription":
      "The class or session is not in the active workspace.",
    "classSession.createTitle": "Schedule a session",
    "classSession.editTitle": "Edit session",
    "classSession.editAction": "Edit session",
    "classSession.formDescription":
      "The timestamp offset must match the selected IANA timezone.",
    "classSession.titleLabel": "Session title",
    "classSession.descriptionLabel": "Description",
    "classSession.startsAtLabel": "Starts",
    "classSession.endsAtLabel": "Ends",
    "classSession.timezoneLabel": "Timezone",
    "classSession.overlapLabel": "When the clock repeats",
    "classSession.overlapEarlier": "Choose the earlier occurrence",
    "classSession.overlapLater": "Choose the later occurrence",
    "classSession.save": "Save session",
    "classSession.saving": "Saving...",
    "classSession.cancel": "Cancel",
    "classSession.cancelAction": "Cancel session",
    "classSession.cancelConfirmTitle": "Cancel this session?",
    "classSession.cancelConfirmDescription":
      "The session remains in history but can no longer be edited.",
    "classSession.cancelConfirm": "Confirm cancellation",
    "classSession.cancelling": "Cancelling...",
    "classSession.cancelled": "Cancelled",
    "classSession.live": "Live",
    "classSession.ended": "Ended",
    "classSession.scheduled": "Scheduled",
    "classSession.updated": "Session updated.",
    "classSession.created": "Session scheduled.",
    "classSession.cancelledSuccess": "Session cancelled.",
    "classSession.timeGap":
      "This time is inside a daylight-saving gap and does not exist.",
    "classSession.timeOverlap":
      "This time repeats. Choose the earlier or later occurrence.",
    "classSession.invalidRange": "The end must be after the start.",
    "classSession.formError":
      "Could not save the session. Check the fields and try again.",
    "classSession.conflict":
      "Someone else updated this session. Reload the latest version and try again.",
    "classSession.scheduleConflict":
      "This class already has a session at that time. Choose another time.",
    "classSession.mutationForbidden": "You cannot change this session.",
    "classSession.loadMore": "Load more sessions",
    "classSession.loadingMore": "Loading more...",
    "classSession.loadMoreError": "Could not load more sessions.",
    "classSession.viewerTime": "Your timezone",
    "classSession.classTime": "Class timezone: {timezone}",
    "classSession.closeDialog": "Close session form",
    "classSession.filterLabel": "Filter sessions",
    "classSession.filterAll": "All",
    "classSession.filterUpcoming": "Upcoming & live",
    "classSession.filterEnded": "Ended",
    "classSession.sortNewest": "Sorted newest first. Switch to earliest first",
    "classSession.sortOldest": "Sorted earliest first. Switch to newest first",
    "classSession.filteredEmpty": "No sessions match this filter.",
    "classSession.durationMinutes": "{minutes} min",
    "classSession.quickActionsLabel": "Class shortcuts",
    "classSession.quickScheduleTitle": "Schedule a new session",
    "classSession.quickScheduleDescription":
      "Pick a time and timezone, then open the room on schedule.",
    "classSession.quickCalendarTitle": "Open your calendar",
    "classSession.quickCalendarDescription":
      "Follow every upcoming session on the Calendar page.",
    "classSession.quickMaterialsTitle": "Open class materials",
    "classSession.quickMaterialsDescription":
      "Lessons, shared files and study documents for this class.",
    "publicSession.createTitle": "Create a public session",
    "publicSession.createDescription":
      "Open a quick online session that isn't tied to a class.",
    "publicSession.close": "Close the public session form",
    "publicSession.defaultTitle": "{name}'s public session",
    "publicSession.titleLabel": "Session title",
    "publicSession.startLabel": "Start time",
    "publicSession.startNow": "Right now",
    "publicSession.startScheduled": "Schedule",
    "publicSession.startAtLabel": "Starts at ({timezone})",
    "publicSession.durationLabel": "Session length",
    "publicSession.durationOption": "{minutes} min",
    "publicSession.organizerLabel": "Organizer",
    "publicSession.previewLabel": "Room capabilities in this workspace",
    "publicSession.featureMedia": "Live audio & video",
    "publicSession.featureWhiteboard": "Collaborative whiteboard",
    "publicSession.featurePdf": "PDF presentation",
    "publicSession.featureCode": "Code editor",
    "publicSession.featureOn": "On",
    "publicSession.featureOff": "Off",
    "publicSession.submitNow": "Create and enter",
    "publicSession.submitScheduled": "Create session",
    "publicSession.submitting": "Creating...",
    "publicSession.titleError":
      "The session title must be 1 to 200 characters.",
    "publicSession.timeError": "Choose a valid start time.",
    "publicSession.createError":
      "The public session couldn't be created. Try again.",
    "publicSession.forbidden":
      "You don't have permission to create sessions in this workspace.",
    "publicSession.launchError":
      "The session was created but the room couldn't open. You can open it again from “Join a public session”.",
    "publicSession.createdTitle": "Public session created",
    "publicSession.createdDescription":
      "When it's time, open the room from “Join a public session”, then invite participants from the waiting room.",
    "publicSession.mediaOff":
      "Online rooms are off in this workspace; the session is still saved for you to follow.",
    "publicSession.codeLabel": "Session code",
    "publicSession.copyDetails": "Copy session details",
    "publicSession.copied": "Session details copied.",
    "publicSession.copyManual":
      "Clipboard access is unavailable; select and copy it manually.",
    "publicSession.shareText": "{title} · {time} · Session code: {code}",
    "publicSession.openRoomNow": "Open the room now",
    "publicSession.done": "Done",
    "publicSession.joinTitle": "Join a public session",
    "publicSession.joinDescription":
      "Paste the waiting-room link from the organizer, or pick one of your sessions below.",
    "publicSession.joinClose": "Close the join public session dialog",
    "publicSession.joinInputLabel": "Waiting-room link or session code",
    "publicSession.joinInputPlaceholder": "Paste a link or code...",
    "publicSession.joinAction": "Enter",
    "publicSession.joinInvalid": "That link or code isn't in a valid format.",
    "publicSession.joinNotFound":
      "This session's room isn't open yet, or you haven't been invited.",
    "publicSession.joinError": "The room couldn't open. Try again.",
    "publicSession.joinHint":
      "Only the organizer and invited members can enter a public session room.",
    "publicSession.listTitle": "Your public sessions",
    "publicSession.listLoading": "Loading public sessions",
    "publicSession.listEmpty": "You have no upcoming public sessions.",
    "publicSession.listFiltered": "No sessions match that keyword.",
    "publicSession.listError": "Public sessions couldn't be loaded.",
    "publicSession.listForbidden":
      "You don't have permission to view public sessions in this workspace.",
    "publicSession.liveNow": "Live now",
    "publicSession.mediaUnavailable": "Online rooms are off in this workspace.",
    "publicSession.bannerLabel": "Public sessions",
    "publicSession.bannerLive": "Live now: {title}",
    "publicSession.bannerSoon": "Starting soon: {title}",
    "publicSession.bannerMore": "+{count} more",
    "publicSession.bannerViewAll": "View all",
    "classInvite.title": "Invite members",
    "classInvite.description":
      "Add people by email or share an invite link for {title}.",
    "classInvite.close": "Close the invite dialog",
    "classInvite.add": "Add",
    "classInvite.linkTitle": "Class invite link",
    "classInvite.linkDescription":
      "Anyone with the link can join until it expires or runs out of uses.",
    "classInvite.createLink": "Generate invite link",
    "classInvite.newLink": "Generate another link",
    "classInvite.inactive": "Only active classes can invite members.",
    "media.prejoin.backToClass": "← Back to classroom",
    "media.prejoin.kicker": "Prejoin check",
    "media.prejoin.title": "Live classroom",
    "media.prejoin.description":
      "Check your camera, microphone and speaker before connecting. Device choices are not stored in the browser.",
    "media.prejoin.loadingClass": "Checking classroom status",
    "media.prejoin.classError":
      "Classroom information is temporarily unavailable.",
    "media.prejoin.classInactive":
      "Only active classes can open a live classroom.",
    "media.prejoin.unsupported":
      "This browser does not provide the required camera and microphone APIs. Use a current Chrome, Edge, Firefox or Safari release.",
    "media.prejoin.camera": "Camera",
    "media.prejoin.microphone": "Microphone",
    "media.prejoin.displayName": "Display name",
    "media.prejoin.join": "Join classroom",
    "media.prejoin.joining": "Connecting...",
    "media.prejoin.joinError":
      "A room credential could not be issued. Check your connection and retry.",
    "media.prejoin.invalidClass": "The classroom address is invalid.",
    "media.prejoin.cannotJoin": "Unable to join the classroom",
    "media.prejoin.checkTitle": "Quick check",
    "media.prejoin.checkHeading": "Devices and connection",
    "media.prejoin.checkCamera":
      "The camera preview is clear and correctly oriented.",
    "media.prejoin.checkMicrophone": "The audio level changes when you speak.",
    "media.prejoin.checkNetwork":
      "Your network is stable before the session starts.",
    "media.prejoin.speakerTest": "Test speaker",
    "media.prejoin.speakerPlaying": "Playing test sound...",
    "media.prejoin.speakerError": "The browser could not play the test sound.",
    "media.prejoin.listenOnlyTitle": "Join in listen-only mode",
    "media.prejoin.listenOnlyDescription":
      "Your current role can watch and listen but cannot publish a camera, microphone or screen share.",
    "media.prejoin.unavailableTitle": "The classroom is not ready",
    "media.p403.invalidSpace":
      "The address does not contain a valid MediaSpace.",
    "media.launch.start": "Start classroom",
    "media.launch.join": "Join classroom",
    "media.launch.opening": "Opening classroom...",
    "media.launch.notReady": "The teacher has not opened this room yet.",
    "media.launch.error": "The classroom could not be opened. Try again.",
    "media.p403.loadingSpace": "Checking the room and your join permission...",
    "media.p403.spaceUnavailable": "The prejoin check cannot be opened",
    "media.p403.spaceUnavailableDescription":
      "The MediaSpace does not exist or is not in the active workspace.",
    "media.p403.roomNotOpen":
      "The room is not open or the active media instance has ended.",
    "media.p403.roomLocked":
      "The room is locked and is not accepting new join attempts.",
    "media.p403.back": "← Back to Home",
    "media.p403.backToClass": "← Back to class",
    "media.p403.title": "Enter Meeting",
    "media.p403.previewLabel": "Local camera preview",
    "media.p403.inviteQuestion":
      "Do you want people to see and hear you in the meeting?",
    "media.p403.allowDevices": "Allow microphone and camera",
    "media.p403.stopPreview": "Stop preview",
    "media.p403.deviceProblem": "The selected device is unavailable",
    "media.p403.join": "Join",
    "media.p403.joining": "Joining…",
    "media.p403.permissionHint":
      "Your browser will ask for permission when you turn this on.",
    "media.p403.permissionNeeded": "Permission needed",
    "media.p403.noDevice": "No device found",
    "media.p403.deviceControls": "Microphone and camera",
    "media.p403.devicesLabel": "Devices",
    "media.p403.moreOptions": "More options",
    "media.p403.noiseSuppression": "Noise suppression",
    "media.p403.waitingTitle": "Waiting to be admitted",
    "media.p403.waitingDescription":
      "Your teacher will let you in shortly. Your microphone and camera aren't connected to the class while you wait.",
    "media.p403.checkAdmission": "Check admission status",
    "media.p403.deviceReset":
      "The selected device is no longer available. TutorHub switched to the browser default.",
    "media.p403.speaker": "Speaker",
    "media.p403.systemDefault": "Default speaker",
    "media.p403.audioMode": "Audio mode",
    "media.p403.speech": "Voice",
    "media.p403.originalSound": "Original sound",
    "media.p403.stopSpeaker": "Stop speaker test",
    "media.p403.nameLabel": "Your Name",
    "media.p403.rememberName": "Remember my name for future meetings",
    "media.p403.nameSaveError": "Your new name couldn't be saved. Try again.",
    "media.p403.termsLead": "By clicking “Join”, you agree to our ",
    "media.p403.termsOfService": "Terms of Service",
    "media.p403.termsJoin": " and ",
    "media.p403.privacyStatement": "Privacy Statement",
    "media.p403.termsTail": ".",
    "media.p403.providerUnavailable":
      "The media service is temporarily unavailable.",
    "media.p403.featureDisabled":
      "Live classroom media is not enabled for this workspace.",
    "media.p403.quotaExceeded": "The room has reached its participant limit.",
    "media.p403.participantConflict":
      "This account already has this classroom open in another tab or device. Close the other session or wait a few seconds and try again.",
    "media.p403.rateLimited":
      "Too many join attempts. Wait before trying again.",
    "media.p403.leave": "Leave room",
    "media.p403.network.offline": "This device is offline",
    "media.p403.speaker.idle": "Not tested",
    "media.p403.speaker.playing": "Playing test sound",
    "media.p403.speaker.success": "Test sound played",
    "media.p403.speaker.blocked":
      "The browser blocked playback; try the speaker test again.",
    "media.p403.speaker.unsupported":
      "The browser will use the system default speaker.",
    "media.p403.speaker.failed": "The test sound could not be played.",
    "media.p403.error.media_permission_denied_or_blocked":
      "Camera or microphone permission was denied. You can still join without them.",
    "media.p403.error.media_device_not_found":
      "No camera or microphone was found. You can still join without them.",
    "media.p403.error.media_device_busy_or_unreadable":
      "Another application is using the device. Close it and try again.",
    "media.p403.error.media_constraints_unavailable":
      "The device does not support the selected settings. TutorHub tried browser defaults.",
    "media.p403.error.media_probe_aborted": "The device check was cancelled.",
    "media.p403.error.media_capture_unsupported_or_policy_blocked":
      "The browser or system policy does not allow media capture on this page.",
    "media.p403.error.audio_output_selection_unsupported":
      "This browser cannot select a speaker; the system default remains available.",
    "media.p403.error.media_playback_blocked":
      "The browser blocked the test sound. Choose Test speaker again.",
    "media.p403.error.media_device_unknown":
      "The device reported an unknown error. You can still join without it.",
    "media.p404.refresh": "Refresh",
    "media.p404.refreshing": "Refreshing...",
    "media.p404.reload": "Reload current state",
    "media.p404.closeDialog": "Close dialog",
    "media.p404.cancel": "Cancel",
    "media.p404.conflict":
      "The room state changed. Reload it before trying again.",
    "media.p404.rateLimited":
      "Too many requests were made. Wait before trying again.",
    "media.p404.unavailable": "The lobby service is temporarily unavailable.",
    "media.p404.commandError":
      "The command could not be completed. Reload and try again.",
    "media.p404.waiting.checking": "Checking...",
    "media.p404.waiting.cancel": "Leave waiting room",
    "media.p404.waiting.cancelling": "Leaving waiting room...",
    "media.p404.waiting.cancelError":
      "The waiting request could not be cancelled. Reload its status and try again.",
    "media.p404.waiting.statusError":
      "The status could not be refreshed. You are still not connected to the media provider.",
    "media.p404.waiting.expiresAt": "This waiting request expires at {time}.",
    "media.p404.waiting.newRequest": "Create a new join request",
    "media.p404.waiting.checkAgain": "Check again",
    "media.p404.waiting.denied.title": "Your join request was denied",
    "media.p404.waiting.denied.description":
      "You cannot request access to this instance again until a moderator explicitly restores it.",
    "media.p404.waiting.cancelled.title": "You left the waiting room",
    "media.p404.waiting.cancelled.description":
      "No media credential was issued. You can create a new request when you are ready.",
    "media.p404.waiting.timeout.title": "Your join request expired",
    "media.p404.waiting.timeout.description":
      "The waiting period ended without a credential. Create a new request to try again.",
    "media.p404.waiting.meeting_ended.title": "The classroom session ended",
    "media.p404.waiting.meeting_ended.description":
      "The room closed before your request was resolved.",
    "media.p404.waiting.provider_unavailable.title":
      "The media service is unavailable",
    "media.p404.waiting.provider_unavailable.description":
      "TutorHub has not issued a credential. Wait briefly and check again.",
    "media.p404.lobby.title": "Waiting room",
    "media.p404.lobby.description":
      "Review each person asking to join, then admit or deny them.",
    "media.p404.lobby.loading": "Loading the waiting room",
    "media.p404.lobby.forbiddenTitle": "The waiting room is unavailable",
    "media.p404.lobby.forbiddenDescription":
      "Your current moderation authority is no longer active.",
    "media.p404.lobby.errorTitle": "The waiting room could not be loaded",
    "media.p404.lobby.errorDescription":
      "The current list could not be confirmed. Try again.",
    "media.p404.lobby.emptyTitle": "No one is waiting",
    "media.p404.lobby.emptyDescription":
      "When someone asks to join the class, their request appears here.",
    "media.p404.lobby.listLabel": "People waiting to be admitted",
    "media.p404.lobby.waiting": "Waiting",
    "media.p404.lobby.admit": "Admit",
    "media.p404.lobby.deny": "Deny",
    "media.p404.lobby.admitNamed": "Admit {name}",
    "media.p404.lobby.denyNamed": "Deny {name}",
    "media.p404.lobby.resolving": "Updating...",
    "media.p404.lobby.admitted": "{name} was admitted.",
    "media.p404.lobby.denied": "{name}'s request was denied.",
    "media.p404.lobby.denyTitle": "Deny this join request?",
    "media.p404.lobby.denyDescription":
      "{name} cannot request access again until a moderator explicitly restores it.",
    "media.p404.lobby.confirmDeny": "Confirm denial",
    "media.p404.invites.title": "Invited members",
    "media.p404.invites.description":
      "Invite only active accounts in this workspace. TutorHub does not create a public link.",
    "media.p404.invites.emailLabel": "Workspace member email",
    "media.p404.invites.emailPlaceholder": "name@workspace.example",
    "media.p404.invites.invalidEmail": "Enter a valid email address.",
    "media.p404.invites.invite": "Invite member",
    "media.p404.invites.inviting": "Inviting...",
    "media.p404.invites.invited": "{name} was granted access.",
    "media.p404.invites.loading": "Loading invited members",
    "media.p404.invites.forbiddenTitle": "Invites cannot be managed",
    "media.p404.invites.forbiddenDescription":
      "Only the current StudyMeeting owner can manage this list.",
    "media.p404.invites.errorTitle": "Invited members could not be loaded",
    "media.p404.invites.errorDescription":
      "The current member grants could not be confirmed.",
    "media.p404.invites.emptyTitle": "No members have been invited",
    "media.p404.invites.emptyDescription":
      "Enter an active workspace member's email to grant explicit access.",
    "media.p404.invites.listLabel": "Invited members",
    "media.p404.invites.active": "Active access",
    "media.p404.invites.revokedStatus": "Revoked",
    "media.p404.invites.revoke": "Revoke",
    "media.p404.invites.restore": "Restore",
    "media.p404.invites.revokeNamed": "Revoke {name}'s access",
    "media.p404.invites.restoreNamed": "Restore {name}'s access",
    "media.p404.invites.updating": "Updating...",
    "media.p404.invites.revoked": "{name}'s access was revoked.",
    "media.p404.invites.restored": "{name}'s access was restored.",
    "media.p404.invites.memberUnavailable":
      "This account cannot be invited. Check that it is an active member of the workspace.",
    "media.p404.invites.revokeTitle": "Revoke this member's access?",
    "media.p404.invites.revokeDescription":
      "{name} cannot create another join request until access is restored.",
    "media.p404.invites.confirmRevoke": "Confirm revocation",
    "media.room.title": "TutorHub classroom",
    "media.room.participantCount": "{count} participants",
    "media.room.participantCountShort": "{count} joined",
    "media.room.participantGrid": "Participant video area",
    "media.room.listenOnly": "Listen-only mode",
    "media.room.connecting": "Connecting",
    "media.room.connected": "Connected",
    "media.room.reconnecting": "Restoring connection",
    "media.room.disconnected": "Disconnected",
    "media.room.failed": "Connection failed",
    "media.room.connectionError":
      "The classroom could not be reached. Return to the prejoin check and try again.",
    "media.room.deviceError":
      "The camera or microphone is unavailable. Check browser permission and the selected device.",
    "media.room.enableAudio": "Enable classroom audio",
    "media.room.dismiss": "Dismiss",
    "media.room.credentialMissing":
      "The room credential expired or is no longer in memory. TutorHub does not persist room tokens in browser storage.",
    "media.room.recoveryKicker": "Device confirmation required",
    "media.room.recoveryTitle": "Return to the prejoin check",
    "media.room.returnToPrejoin": "Open device check",
    "media.room.disconnectedKicker": "The classroom session has ended",
    "media.room.disconnectedTitle": "You left the classroom",
    "media.room.disconnectedDescription":
      "You can rejoin with a new token or return to the class information page.",
    "media.room.rejoin": "Rejoin room",
    "media.room.backToClass": "Back to classroom",
    "media.p409.reauthorizationRequired":
      "The connection ended. TutorHub is checking current authority before a new session can be issued.",
    "media.p409.participantRemoved":
      "You were removed from this instance. The old token was cleared and cannot reconnect.",
    "media.p409.roomEnded":
      "This media instance ended. The old token was cleared; wait for the host to recover or open a new instance.",
    "media.p409.duplicateIdentity":
      "Another connection replaced this session. TutorHub will not automatically reuse the old token.",
    "media.p409.recoveryTitle": "Recover media instance",
    "media.p410.title": "Connection diagnostics",
    "media.p410.privacy":
      "The 24-hour support export is pseudonymized and contains no token, device identity, or media data.",
    "media.p410.load": "Load 24-hour metrics",
    "media.p410.loading": "Loading metrics",
    "media.p410.error": "Diagnostics could not be loaded safely. Try again.",
    "media.p410.joinSuccess": "Join success rate",
    "media.p410.p95": "P95 time to media",
    "media.p410.reconnect": "Reconnect succeeded/failed",
    "media.p410.download": "Download redacted JSON",
    "media.p409.recoveryDescription":
      "The latest provider instance failed. Create one recovery instance in the same classroom.",
    "media.p409.recoveryRetryDescription":
      "The recovery request was saved but the provider has not converged. Safely retry the same request.",
    "media.p409.recoveryAction": "Create recovery instance",
    "media.p409.recoveryRetry": "Retry recovery",
    "media.p409.recoveryPending": "Recovering…",
    "media.p405.toolbar": "Classroom controls",
    "media.p405.layoutGroup": "Layout mode",
    "media.p405.layoutGrid": "Grid",
    "media.p405.layoutActiveSpeaker": "Active speaker",
    "media.p405.layoutPresentation": "Presentation",
    "media.p405.layoutMenu": "Change layout",
    "media.p405.gridLabel": "Stable video grid",
    "media.p405.stageLabel": "Main stage",
    "media.p405.railLabel": "Participant rail",
    "media.p405.openParticipants": "Open participant list",
    "media.p405.close": "Close",
    "media.p405.fullscreenEnter": "Full screen (Shift+F)",
    "media.p405.fullscreenExit": "Exit full screen (Esc)",
    "media.p405.stageFocusOn": "Expand the stage",
    "media.p405.stageFocusOff": "Show the video strip",
    "media.p506.toolAutoOpened": "{title} is now being presented on the stage.",
    "media.p405.previousPage": "Previous video page",
    "media.p405.nextPage": "Next video page",
    "media.p405.page": "Page {page} of {pages}",
    "media.p405.pagination": "Video page navigation",
    "media.p405.pin": "Pin {name}",
    "media.p405.unpin": "Unpin {name}",
    "media.p405.microphoneOn": "Turn microphone off",
    "media.p405.microphoneOff": "Turn microphone on",
    "media.p405.cameraOn": "Turn camera off",
    "media.p405.cameraOff": "Turn camera on",
    "media.p405.shareStart": "Share screen",
    "media.p405.shareStop": "Stop sharing screen",
    "media.p405.devices": "Devices",
    "media.p405.microphoneDevice": "Active microphone",
    "media.p405.cameraDevice": "Active camera",
    "media.p405.speakerDevice": "Active speaker device",
    "media.p405.defaultDevice": "Default device",
    "media.p405.leave": "Leave room",
    "media.p405.leaveTitle": "Leave the classroom?",
    "media.p405.leaveDescription":
      "Your camera, microphone and screen share will stop immediately.",
    "media.p405.leaveConfirm": "Leave classroom",
    "media.p405.leaveCancel": "Stay",
    "media.p405.leaveOrEnd": "Leave or end room",
    "media.p405.leaveOptions": "Leave options",
    "media.p405.noParticipants": "There is no participant video to show yet.",
    "media.p405.subscribeRestricted":
      "This session was not granted permission to receive other participants' media.",
    "media.p405.listenOnlyDescription":
      "You are in listen-only mode; camera and microphone publishing was not granted.",
    "media.fx.title": "Backgrounds and effects",
    "media.fx.tabBackgrounds": "Backgrounds",
    "media.fx.tabLighting": "Lighting",
    "media.fx.tabsLabel": "Effect type",
    "media.fx.groupBlur": "Blur & personal",
    "media.fx.groupSpaces": "Learning spaces",
    "media.fx.none": "None",
    "media.fx.blurLight": "Slight blur",
    "media.fx.blurStrong": "Strong blur",
    "media.fx.upload": "Upload image",
    "media.fx.uploading": "Processing image…",
    "media.fx.customImage": "Your image {index}",
    "media.fx.removeCustom": "Remove your image {index}",
    "media.fx.customRemoved": "Personal background removed.",
    "media.fx.customAdded": "Personal background added and selected.",
    "media.fx.customPrivacy":
      "Uploads are re-compressed, stripped of location data and stay on this device (up to {count} images).",
    "media.fx.customUnavailable":
      "This browser can't store personal backgrounds.",
    "media.fx.error.unsupported_type":
      "Only JPG, PNG or WebP images are supported.",
    "media.fx.error.too_large": "The image is larger than 8 MB.",
    "media.fx.error.decode_failed":
      "This image couldn't be read. Try another one.",
    "media.fx.error.limit_reached":
      "You already have {count} images. Remove one to add another.",
    "media.fx.error.storage_unavailable":
      "The image couldn't be saved on this device.",
    "media.fx.preset.academic-library": "Library",
    "media.fx.preset.modern-classroom": "Classroom",
    "media.fx.preset.nordic-study": "Nordic study",
    "media.fx.preset.lecture-studio": "Lecture hall",
    "media.fx.preset.daylight-office": "Daylight office",
    "media.fx.preset.warm-lounge": "Reading room",
    "media.fx.preset.botanical-calm": "Botanical",
    "media.fx.brightnessLegend": "Face brightness",
    "media.fx.brightness.normal": "Default",
    "media.fx.brightness.low_light": "Low-light boost",
    "media.fx.brightness.studio_bright": "Studio bright",
    "media.fx.toneLegend": "Color tone",
    "media.fx.tone.natural": "Natural",
    "media.fx.tone.warm": "Warm",
    "media.fx.tone.crisp": "Crisp",
    "media.fx.lightingHint":
      "Gentle light correction; your features stay unchanged.",
    "media.fx.resetLighting": "Reset to default",
    "media.fx.resetAll": "Turn off all effects",
    "media.fx.cameraOff":
      "Your camera is off. You can still pick an effect; the camera only turns on when you ask.",
    "media.fx.turnOnCamera": "Turn on camera to preview",
    "media.fx.previewLabel": "Effects preview",
    "media.fx.onDeviceHint":
      "Effects run on this device; no video frame is sent to a server for processing.",
    "media.fx.status.loading": "Applying effect…",
    "media.fx.status.unsupported":
      "This device or browser doesn't support this effect; using your original camera.",
    "media.fx.status.failed":
      "The effect couldn't be applied; using your original camera. Choose it again to retry.",
    "media.fx.status.overloaded":
      "Effects were turned off because the device is overloaded; using your original camera. Choose one again to retry.",
    "media.fx.activeDescription": "On: {name}",
    "media.fx.short.low_light": "Low-light boost",
    "media.fx.short.studio_bright": "Studio bright",
    "media.fx.short.warm": "Warm",
    "media.fx.short.crisp": "Crisp",
    "media.fx.short.custom": "Your image",
    "media.fx.drawerDescription":
      "Changes apply to your camera only and never cover the whiteboard.",
    "media.fx.selfPreview": "Your camera",
    "media.fx.drawerCameraOff":
      "Turn on your camera to preview effects on yourself.",
    "media.fx.close": "Close",
    "media.fx.done": "Done",
    "media.fx.openEffects": "Backgrounds and effects",
    "media.p405.degradation.reduced-visible-video":
      "The network is unstable. TutorHub is showing fewer videos while keeping audio and room controls available.",
    "media.p405.degradation.lower-remote-quality":
      "Remote video quality was reduced to protect classroom audio and controls.",
    "media.p405.degradation.stage-only-video":
      "Only the main video continues. The participant list, audio and room controls remain available.",
    "media.p405.degradation.audio-only":
      "Video is paused because the connection is weak. Classroom audio and controls remain available.",
    "media.p405.deviceUpdateError":
      "The device or media state could not be changed. Check browser permission and try again.",
    "media.p405.participantVideo": "Video from {name}",
    "media.p405.screenShare": "Screen shared by {name}",
    "media.p405.participantFallback": "Participant",
    "media.p406.loading": "Syncing the classroom roster...",
    "media.p406.refreshing": "Refreshing",
    "media.p406.loadError":
      "The classroom roster and signals could not be synchronized.",
    "media.p406.retry": "Retry synchronization",
    "media.p406.openRoster": "Open classroom roster",
    "media.p406.openRosterWaiting":
      "Open classroom roster ({count} waiting to join)",
    "media.p406.lobbyWaiting": "{count} waiting to join",
    "media.p406.viewWaitingRoom": "View waiting room",
    "media.p406.rosterTitle": "Classroom roster",
    "media.p406.rosterLabel": "Participants in classroom order",
    "media.p406.rosterEmpty": "There are no participants in the roster yet.",
    "media.p406.you": "You",
    "media.p406.raiseHand": "Raise hand",
    "media.p406.lowerOwnHand": "Lower your hand",
    "media.p406.raisedHand": "Your hand is raised.",
    "media.p406.loweredOwnHand": "Your hand is lowered.",
    "media.p406.ownHandPosition": "Your queue position is {position}.",
    "media.p406.handQueuePosition": "Hand raised, position {position}",
    "media.p406.lowerNamedHand": "Lower {name}'s hand",
    "media.p406.lowerAllHands": "Lower all hands",
    "media.p406.loweredHand": "The participant's hand was lowered.",
    "media.p406.loweredAllHands": "All hands were lowered.",
    "media.p406.reactions": "Send a reaction",
    "media.p406.reactionMenu": "Choose a reaction",
    "media.p406.reactionSent": "Reaction sent.",
    "media.p406.reactionAnnouncement":
      "There are {count} reactions visible in the classroom.",
    "media.p406.reaction.thumbs_up": "Thumbs up",
    "media.p406.reaction.clap": "Clap",
    "media.p406.reaction.heart": "Heart",
    "media.p406.reaction.celebrate": "Celebrate",
    "media.p406.reaction.laugh": "Laugh",
    "media.p406.reaction.surprised": "Surprised",
    "media.p406.role.host": "Host",
    "media.p406.role.co_host": "Co-host",
    "media.p406.role.teaching_assistant": "Teaching assistant",
    "media.p406.role.attendee": "Attendee",
    "media.p406.connection.joining": "Joining",
    "media.p406.connection.connected": "Connected",
    "media.p406.connection.reconnecting": "Reconnecting",
    "media.p406.forbidden": "Your classroom signal permissions changed.",
    "media.p406.conflict":
      "The classroom roster changed. Retry after synchronization.",
    "media.p406.rateLimited": "You are acting too quickly. Try again later.",
    "media.p406.actionError":
      "The classroom action could not be completed. Please retry.",
    "media.people.title": "People ({count})",
    "media.people.titlePlain": "People",
    "media.people.search": "Search for people",
    "media.people.clearSearch": "Clear search",
    "media.people.noResultsTitle": "No results for “{query}”",
    "media.people.noResultsDescription":
      "Check the spelling or try typing without accents.",
    "media.people.syncing": "Syncing…",
    "media.people.syncError": "The list could not be synced.",
    "media.people.retry": "Try again",
    "media.people.loading": "Loading participants",
    "media.people.empty": "Nobody is in the class yet.",
    "media.people.inClass": "In class",
    "media.people.staffGroup": "Teachers & organizers",
    "media.people.studentGroup": "Students",
    "media.people.everyoneGroup": "Participants",
    "media.people.role.host": "Host",
    "media.people.role.co_host": "Co-host",
    "media.people.role.teaching_assistant": "Teaching assistant",
    "media.people.connection.joining": "Joining…",
    "media.people.connection.reconnecting": "Reconnecting…",
    "media.people.lowerHand": "Lower hand",
    "media.people.moreActions": "More actions",
    "media.people.code.editing": "Can edit Code",
    "media.people.code.grant": "Let edit Code (10 min)",
    "media.people.code.revoke": "Stop Code editing",
    "media.people.code.limitHint": "{max} students are already editing",
    "media.people.code.limitError":
      "Up to {max} students can edit at the same time",
    "media.people.code.failed": "Couldn't update Code editing. Try again.",
    "media.people.code.menu": "Actions for {name}",
    "media.people.pdf.annotating": "Can draw on Documents",
    "media.people.pdf.grant": "Let draw on Documents (10 min)",
    "media.people.pdf.revoke": "Stop Documents drawing",
    "media.people.pdf.limitHint": "{max} students are already drawing",
    "media.people.pdf.limitError":
      "Up to {max} students can draw on Documents at the same time",
    "media.people.pdf.failed": "Couldn't update Documents drawing. Try again.",
    "media.people.micOff": "Microphone off",
    "media.people.speaking": "Speaking",
    "media.people.lowerAll": "Lower all hands ({count})",
    "media.people.hostActions": "Host actions",
    "media.people.waitingSection": "Waiting to join",
    "media.people.waitingGroup": "Waiting to be admitted",
    "media.people.admit": "Admit",
    "media.people.waitingMenu": "More actions for {name}",
    "media.people.waitingAnnouncement":
      "Someone asked to join. {count} waiting.",
    "media.people.waitingLoading": "Loading the waiting room",
    "media.p407.roomControls": "Classroom moderation controls",
    "media.p407.lockRoom": "Lock room",
    "media.p407.unlockRoom": "Unlock room",
    "media.p407.endRoom": "End room",
    "media.p407.endTitle": "End this classroom?",
    "media.p407.endDescription":
      "The room will stop issuing credentials and participants will disconnect after the provider confirms the command.",
    "media.p407.confirmEnd": "Confirm end",
    "media.p407.participantMenu": "Moderate {name}",
    "media.p407.promoteCoHost": "Promote to co-host",
    "media.p407.demoteCoHost": "Demote co-host",
    "media.p407.remoteMute": "Mute microphone remotely",
    "media.p407.remove": "Remove from room",
    "media.p407.removeTitle": "Remove this participant?",
    "media.p407.removeDescription":
      "{name} will disconnect and cannot rejoin until access is explicitly restored.",
    "media.p407.confirmRemove": "Confirm removal",
    "media.p407.cancel": "Cancel",
    "media.p407.submitting": "Submitting command...",
    "media.p407.providerPending":
      "TutorHub accepted the command and is waiting for provider confirmation.",
    "media.p407.applied": "The moderation change was confirmed.",
    "media.p407.reconcileRequired":
      "The provider result could not be confirmed. Synchronize the room before continuing.",
    "media.p407.error.forbidden": "Your room moderation authority changed.",
    "media.p407.error.conflict":
      "The room or participant changed. Synchronize and try again.",
    "media.p407.error.rate_limited":
      "You are acting too quickly. Wait and try again.",
    "media.p407.error.provider_unavailable":
      "The media provider is unavailable. The change was not confirmed.",
    "media.p407.error.unknown":
      "The moderation action could not be completed. Please retry.",
    "media.p408.openChat": "Open in-room chat",
    "media.p408.title": "In-room chat",
    "media.p408.loading": "Opening persistent room history",
    "media.p408.unavailableTitle": "Chat is unavailable",
    "media.p408.unavailableDescription":
      "The room does not exist or you no longer have access to this history.",
    "media.p408.forbiddenTitle": "Chat cannot be opened",
    "media.p408.forbiddenDescription": "Your in-room chat access has changed.",
    "media.p408.errorTitle": "Chat could not be opened",
    "media.p408.errorDescription":
      "The room history could not be confirmed. Please retry.",
    "media.chat.subtitle": "Saved for class members · To: Everyone",
    "media.chat.openWithUnread": "Open in-room chat, {count} unread messages",
    "media.chat.hostSwitch": "Let participants send messages",
    "media.chat.hostSwitchHint":
      "Teachers and co-hosts can always send messages.",
    "media.chat.switchOnAnnouncement": "Participants can send messages again.",
    "media.chat.switchOffAnnouncement": "Participant messages are paused.",
    "media.chat.switchFailed":
      "The chat permission could not be changed. Try again.",
    "media.chat.readOnlyPaused": "The teacher has paused participant messages.",
    "media.chat.readOnlyEnded":
      "This class has ended — chat history is read-only.",
    "media.chat.readOnlyGeneric":
      "You can read messages but cannot send right now.",
    "media.chat.streamLabel": "Room messages",
    "media.chat.emptyTitle": "No messages yet",
    "media.chat.emptyHint":
      "Say hello, or share an emoji, a homework photo or a lesson file with the class.",
    "media.chat.emptyReadOnly": "Class messages will appear here.",
    "media.chat.today": "Today",
    "media.chat.yesterday": "Yesterday",
    "media.chat.loadOlder": "Load earlier messages",
    "media.chat.loadingOlder": "Loading earlier messages…",
    "media.chat.you": "You",
    "media.chat.edited": "(edited)",
    "media.chat.deleted": "This message was removed",
    "media.chat.moderated": "Message removed by teacher",
    "media.chat.actionsLabel": "Message actions",
    "media.chat.delete": "Delete",
    "media.chat.remove": "Remove message",
    "media.chat.removedAnnouncement": "Message removed for everyone.",
    "media.chat.recallExpired":
      "Messages can only be unsent within 24 hours of sending.",
    "media.chat.moderationForbidden":
      "Only teachers can remove other members' messages.",
    "media.chat.replyRecalled": "Message unsent",
    "media.chat.replyModerated": "Message removed by teacher",
    "media.chat.replyPrefix": "Reply",
    "media.chat.copy": "Copy",
    "media.chat.copied": "Message copied.",
    "media.chat.copyFailed": "The message could not be copied.",
    "media.chat.deletedAnnouncement": "Message removed.",
    "media.chat.deleteFailed": "The message could not be removed. Try again.",
    "media.chat.jumpToLatest": "New messages",
    "media.chat.placeholder": "Type a message...",
    "media.chat.composerLabel": "Message text",
    "media.chat.composerHint": "Enter to send, Shift+Enter for a new line.",
    "media.chat.composerHintUpload":
      "Enter to send, Shift+Enter for a new line. Paste a screenshot or drop files onto the chat panel.",
    "media.chat.counter": "{count}/{max}",
    "media.chat.send": "Send",
    "media.chat.attachImage": "Send an image",
    "media.chat.attachFile": "Attach a file",
    "media.chat.stagedLabel": "Attachments to send",
    "media.chat.removeAttachment": "Remove {name}",
    "media.chat.retryAttachment": "Retry {name}",
    "media.chat.uploading": "Uploading {name}",
    "media.chat.uploadingShort": "Uploading…",
    "media.chat.uploadFailed": "Upload failed",
    "media.chat.uploadType": "Type not supported",
    "media.chat.uploadSize": "Too large",
    "media.chat.imageFailed": "Image could not be processed",
    "media.chat.tooMany": "Up to {count} attachments per message.",
    "media.chat.typeRejected":
      "“{name}” is not supported. Send PNG, JPEG, WebP or GIF images, or PDF, Word, Excel, PowerPoint, TXT, CSV, MD or ZIP files.",
    "media.chat.sizeRejected":
      "“{name}” is too large: images up to 5 MB, files up to 10 MB.",
    "media.chat.sendFailed": "The message was not sent. Try again.",
    "media.chat.rateLimited":
      "You are sending a little fast. Try again in a moment.",
    "media.chat.attachmentExpired":
      "The attachment expired or was already sent. Upload it again.",
    "media.chat.attachmentsLabel": "Attachments",
    "media.chat.dropTitle": "Drop images or files here to send",
    "media.chat.viewImage": "View image {name}",
    "media.chat.imageLoading": "Loading image",
    "media.chat.imageError": "Image unavailable — select to retry",
    "media.chat.download": "Download {name}",
    "media.chat.downloadShort": "Download",
    "media.chat.downloadFailed": "The file could not be downloaded. Try again.",
    "media.chat.downloadOriginal": "Download original",
    "media.chat.lightboxClose": "Close image",
    "media.chat.lightboxDescription":
      "An image attached in the classroom chat.",
    "media.chat.expression.open": "Stickers and emoji",
    "media.chat.expression.title": "Pick a sticker or emoji",
    "media.chat.expression.tabs": "Expression type",
    "media.chat.expression.tabSticker": "Sticker",
    "media.chat.expression.tabEmoji": "Emoji",
    "media.chat.sticker.search": "Search stickers",
    "media.chat.sticker.searchPlaceholder": "Search stickers…",
    "media.chat.sticker.clearSearch": "Clear search",
    "media.chat.sticker.hint": "Pick a sticker to send it right away.",
    "media.chat.sticker.recent": "Recent",
    "media.chat.sticker.results": "{count} stickers",
    "media.chat.sticker.empty": "No matching stickers.",
    "media.chat.sticker.loading": "Loading stickers…",
    "media.chat.sticker.loadFailed": "Couldn't load the stickers.",
    "media.chat.sticker.retry": "Try again",
    "media.chat.sticker.readOnly":
      "This conversation is read-only, so stickers can't be sent.",
    "media.chat.sticker.sending": "Sending sticker…",
    "media.chat.sticker.packs": "Sticker packs",
    "media.chat.sticker.creditsLabel":
      "Credits for the {title} pack under {license} (opens in a new tab)",
    "media.chat.emoji.open": "Emoji",
    "media.chat.emoji.title": "Pick an emoji",
    "media.chat.emoji.search": "Search emoji",
    "media.chat.emoji.searchPlaceholder": "Search emoji…",
    "media.chat.emoji.clearSearch": "Clear search",
    "media.chat.emoji.categories": "Emoji categories",
    "media.chat.emoji.results": "{count} results",
    "media.chat.emoji.empty": "No matching emoji.",
    "media.chat.emoji.loading": "Loading emoji…",
    "media.chat.emoji.loadFailed": "Couldn't load the emoji set.",
    "media.chat.emoji.retry": "Try again",
    "media.chat.emoji.recentHint": "Emoji you use will appear here",
    "media.chat.emoji.category.recent": "Recent",
    "media.chat.emoji.category.smileys": "Smileys & Emotion",
    "media.chat.emoji.category.people": "People & Body",
    "media.chat.emoji.category.nature": "Animals & Nature",
    "media.chat.emoji.category.food": "Food & Drink",
    "media.chat.emoji.category.activities": "Activities",
    "media.chat.emoji.category.travel": "Travel & Places",
    "media.chat.emoji.category.objects": "Objects",
    "media.chat.emoji.category.symbols": "Symbols",
    "media.chat.emoji.category.flags": "Flags",
    "home.kicker": "Learning workspace",
    "home.title": "Today at a glance",
    "home.description":
      "Track important learning sessions, conversations and files in the current workspace.",
    "home.search.title": "Search this workspace",
    "home.search.description":
      "Find session, conversation and ready-file metadata that you are allowed to view.",
    "home.search.label": "Search terms",
    "home.search.placeholder": "Find a session, conversation or file...",
    "home.search.loading": "Searching...",
    "home.search.error": "Search is temporarily unavailable in this workspace.",
    "home.search.empty": "No authorized results match “{query}”.",
    "home.search.results": "Authorized search results",
    "home.search.kindConversation": "Message",
    "home.search.kindFile": "File",
    "home.search.kindSession": "Session",
    "home.search.directConversation": "Direct conversation",
    "home.search.classConversation": "Class conversation",
    "home.dashboard.title": "Needs your attention",
    "home.dashboard.description":
      "Each area loads independently, so one service failure does not break the dashboard.",
    "home.viewCalendar": "View calendar",
    "home.openMessages": "Open messages",
    "home.upcoming.title": "Upcoming sessions",
    "home.upcoming.empty": "No sessions are scheduled in the next 90 days.",
    "home.unread.title": "Unread",
    "home.unread.messages": "Messages",
    "home.unread.notifications": "Notifications",
    "home.unread.count": "{count} unread items",
    "home.recentFiles.title": "Recent files",
    "home.recentFiles.empty":
      "No ready files are available in classes you can view.",
    "home.quickLinks": "Workspace shortcuts",
    "home.loading": "Loading",
    "home.retryShort": "Retry",
    "home.retryArea": "Retry {area}",
    "home.cardError":
      "This area could not load. The other dashboard areas remain available.",
    "home.workspace": "Workspace",
    "home.workspaceValue": "Internal preview",
    "home.role": "Displayed role",
    "home.roleValue": "Instructor",
    "home.language": "Interface language",
    "home.language.vi": "Vietnamese",
    "home.serviceTitle": "Core API status",
    "home.serviceDescription":
      "The health endpoint is checked through TanStack Query with a short cache and bounded retry.",
    "home.serviceLoading": "Checking Core API...",
    "home.serviceReady": "TutorHub API is ready · {environment}",
    "home.serviceError": "We could not connect to the Core API.",
    "home.retry": "Check again",
    "home.nextTitle": "Workspace sections in preparation",
    "home.nextDescription":
      "These routes provide the workspace frame only; they do not replace module business logic.",
    "home.openModule": "Open {module}",
    "page.comingSoon": "This workspace section is being prepared",
    "page.moduleDescription":
      "P1-02 establishes the route, interface states and vertical-slice attachment point. Business logic belongs to a separate task.",
    "page.backToHome": "Back to overview",
    "state.forbiddenTitle": "You do not have access to this area",
    "state.forbiddenDescription":
      "This route guard demonstrates a UI contract only. The backend must still enforce authorization.",
    "state.notFoundTitle": "We could not find that page",
    "state.notFoundDescription":
      "The address may have changed or the page has not been implemented yet.",
    "state.errorTitle": "The system could not process that request",
    "state.errorDescription":
      "Try again. If the issue continues, the operations team should review server logs.",
    "state.offlineTitle": "You are offline",
    "state.offlineDescription":
      "A network connection is not available. Server-backed data will load when connectivity returns.",
    "state.goHome": "Go to overview",
    "state.retry": "Try again",
    "stepUp.methodTotp": "Authenticator app",
    "stepUp.totpIntro":
      "Open your authenticator app (Google Authenticator, Microsoft Authenticator, Apple Passwords…) and enter the 6-digit code shown for TutorHub.",
    "stepUp.totpLabel": "Authenticator code",
    "stepUp.totpHint":
      "6 digits. Recovery codes do not work here — they are only for signing in.",
    "stepUp.totpRequired":
      "Enter the 6-digit code from your authenticator app.",
    "stepUp.totpFormat": "The authenticator code has exactly 6 digits.",
    "stepUp.totpInvalid":
      "That code is wrong or was already used. Wait for the next code in the app and try again.",
    "stepUp.aal2Description":
      "This action needs two-step verification: confirm with a passkey or a code from your authenticator app. TutorHub then resumes the action.",
    "stepUp.aal2NoMethod":
      "Your account has no passkey or authenticator app that can complete two-step verification in this browser.",
    "stepUp.aal2PasskeyUnsupported":
      "Your account can only complete two-step verification with a passkey, which this browser does not support. Use another browser or also set up an authenticator app.",
    "stepUp.aal2SettingsHint":
      "Open Settings to set up an authenticator app or add a passkey, then try the action again.",
    "stepUp.aal2SetupHere":
      "Set up an authenticator app or add a passkey on this Settings page, then try the action again.",
    "stepUp.aal2OpenSettings": "Open security settings",
    "stepUp.close": "Close",
    "security.mfaOn": "On",
    "security.mfaRecoveryRemaining": "{count}/10 recovery codes",
    "passkeys.assuranceRequired":
      "Your account has a second factor, so changing passkeys needs two-step verification (a passkey or your authenticator app).",
    "profile.passwordAssuranceRequired":
      "Your account has a second factor, so setting a password needs two-step verification (a passkey or your authenticator app).",
    "profile.identityAssuranceRequired":
      "Your account has a second factor, so linking an identity needs two-step verification (a passkey or your authenticator app).",
    "mfa.cardTitle": "Authenticator app",
    "mfa.cardDescription":
      "Two-step verification with a 6-digit code from Google Authenticator, Microsoft Authenticator, Apple Passwords or a similar app.",
    "mfa.loading": "Loading two-step verification status",
    "mfa.loadErrorTitle": "Two-step verification status unavailable",
    "mfa.loadError":
      "The two-step verification status could not be loaded. Try again.",
    "mfa.statusOn": "On",
    "mfa.statusOff": "Off",
    "mfa.offDescription":
      "When on, every sign-in also asks for a code from your authenticator app (or a recovery code).",
    "mfa.setup": "Set up authenticator app",
    "mfa.settingUp": "Preparing...",
    "mfa.enrollTitle": "Add TutorHub to your authenticator app",
    "mfa.enrollStepScan":
      "Open your authenticator app, choose to add an account and scan this QR code.",
    "mfa.enrollStepManual":
      "Can't scan it? Enter this setup key in the app instead (key type: time-based).",
    "mfa.enrollStepConfirm":
      "Enter the 6-digit code the app shows to confirm and turn it on.",
    "mfa.qrLabel": "QR code that adds TutorHub to your authenticator app",
    "mfa.qrUnavailable":
      "A QR code could not be created for this setup. Enter the setup key manually.",
    "mfa.issuerLabel": "Issuer",
    "mfa.accountLabel": "Account",
    "mfa.secretLabel": "Setup key",
    "mfa.copySecret": "Copy setup key",
    "mfa.secretCopied": "Setup key copied.",
    "mfa.copyFailed": "Copying failed. Select the text and copy it manually.",
    "mfa.confirmForm": "Confirm authenticator app",
    "mfa.codeLabel": "6-digit code from the app",
    "mfa.codeHint": "The code changes every 30 seconds.",
    "mfa.codeRequired": "Enter the 6-digit code.",
    "mfa.codeFormat": "The code has exactly 6 digits.",
    "mfa.codeInvalid":
      "That code is wrong or was already used. Wait for the next code in the app and try again.",
    "mfa.confirm": "Verify and turn on",
    "mfa.confirming": "Verifying...",
    "mfa.cancel": "Cancel",
    "mfa.enabledDone":
      "Two-step verification is on. Store your recovery codes somewhere safe.",
    "mfa.remaining": "{count} of 10 recovery codes left.",
    "mfa.remainingLow":
      "You are running low on recovery codes. Generate a new set and store it safely.",
    "mfa.remainingNone":
      "You have no recovery codes left. Generate a new set now so you keep access without your authenticator app.",
    "mfa.regenerate": "Generate new recovery codes",
    "mfa.regenerating": "Generating...",
    "mfa.regenerateTitle": "Generate new recovery codes?",
    "mfa.regenerateDescription":
      "Every current recovery code stops working immediately. You will get 10 new codes, shown only once.",
    "mfa.regenerateConfirm": "Generate new codes",
    "mfa.regenerateDone":
      "New recovery codes were generated; the old ones no longer work.",
    "mfa.disable": "Turn off authenticator app",
    "mfa.disabling": "Turning off...",
    "mfa.disableTitle": "Turn off the authenticator app?",
    "mfa.disableDescription":
      "Sign-in will no longer ask for an app code, and every current recovery code is also cancelled. Your account becomes less secure.",
    "mfa.disableConfirm": "Turn off two-step verification",
    "mfa.disabledDone":
      "The authenticator app was turned off and its recovery codes cancelled.",
    "mfa.conflict":
      "Two-step verification changed meanwhile (perhaps in another tab). TutorHub reloaded the latest status.",
    "mfa.reauthRequired":
      "Confirm it's you (within the last 10 minutes) before changing two-step verification.",
    "mfa.assuranceRequired":
      "Your account has a second factor, so this change needs two-step verification (a passkey or your authenticator app).",
    "mfa.rateLimited": "Too many attempts. Try again in {seconds} seconds.",
    "mfa.rateLimitedNoWait": "Too many attempts. Wait a moment and try again.",
    "mfa.busy":
      "This is temporarily unavailable. Try again in {seconds} seconds.",
    "mfa.busyNoWait": "This is temporarily unavailable. Try again later.",
    "mfa.network":
      "Cannot reach TutorHub. Check your connection and try again.",
    "mfa.actionError": "The action could not be completed. Try again.",
    "mfa.codesTitle": "Save your recovery codes",
    "mfa.codesDescription":
      "Each code works once to sign in when you don't have your authenticator app. These codes will not be shown again.",
    "mfa.codesWarning":
      "Anyone with these codes can get past your two-step verification. Do not share them.",
    "mfa.codesListLabel": "Recovery codes",
    "mfa.codesCopy": "Copy all",
    "mfa.codesCopied": "All 10 recovery codes copied.",
    "mfa.codesDownload": "Download .txt file",
    "mfa.codesFileHeading": "TutorHub recovery codes",
    "mfa.codesFileWarning":
      "Each code works only once. Keep this file somewhere safe.",
    "mfa.codesAcknowledge": "I have saved these recovery codes somewhere safe",
    "mfa.codesDone": "Done",
    "shell.noWorkspaceTitle": "No workspace selected",
    "shell.noWorkspace":
      "You are in account settings without an active workspace. Choose or create a workspace to use everything else.",
    "shell.chooseWorkspace": "Choose or create a workspace",
    "workspace.openSettings": "Account settings",
    "workspace.adminMfaRequiredTitle":
      "This admin workspace needs two-step verification",
    "workspace.adminMfaRequired":
      "To open a workspace as an administrator, complete two-step verification with a passkey or your authenticator app. If you have neither yet, set one up in account settings.",
    "workspace.adminMfaVerify": "Verify now",
    "workspace.adminMfaSetup": "Set up two-step verification",
    "accountLink.verifyNow": "Verify with a second factor",
    "schoolSSO.title": "School SSO",
    "schoolSSO.description":
      "Let students and staff sign in with the school's Google Workspace or Microsoft Entra ID account once you verify the email domain through DNS.",
    "schoolSSO.loading": "Loading school SSO settings",
    "schoolSSO.errorTitle": "School SSO settings unavailable",
    "schoolSSO.errorDescription":
      "We could not load the connections and domains. Check the connection and try again.",
    "schoolSSO.forbiddenTitle": "School SSO management unavailable",
    "schoolSSO.forbiddenDescription":
      "Only administrators of this workspace can manage school SSO.",
    "schoolSSO.assuranceTitle": "Two-step verification required",
    "schoolSSO.assuranceDescription":
      "Verify with a passkey or your authenticator app to manage school SSO.",
    "schoolSSO.verifyNow": "Verify now",
    "schoolSSO.emptyTitle": "No school connection yet",
    "schoolSSO.emptyDescription":
      "Create a Google Workspace or Microsoft Entra ID connection, then add and verify the school's email domain.",
    "schoolSSO.createTitle": "New connection",
    "schoolSSO.kindLabel": "School identity provider",
    "schoolSSO.kindGoogle": "Google Workspace",
    "schoolSSO.kindEntra": "Microsoft Entra ID",
    "schoolSSO.orgIDsGoogleLabel": "Google Workspace organization domains (hd)",
    "schoolSSO.orgIDsEntraLabel": "Microsoft Entra tenant IDs (tid)",
    "schoolSSO.orgIDsGoogleHint":
      "One domain per line (or comma-separated), for example school.edu.",
    "schoolSSO.orgIDsEntraHint":
      "One UUID per line (or comma-separated), from the Microsoft Entra overview page.",
    "schoolSSO.orgIDsRequired": "Enter at least one value.",
    "schoolSSO.orgIDsInvalidGoogle":
      "Each value must be a valid domain, for example school.edu.",
    "schoolSSO.orgIDsInvalidEntra":
      "Each value must be a valid tenant ID (UUID).",
    "schoolSSO.orgIDsTooMany": "Use at most 64 values without duplicates.",
    "schoolSSO.createAction": "Create connection",
    "schoolSSO.createSuccess":
      "Connection created. It stays disabled until you enable it.",
    "schoolSSO.connectionsLabel": "School SSO connections",
    "schoolSSO.statusEnabled": "Enabled",
    "schoolSSO.statusDisabled": "Disabled",
    "schoolSSO.enforcedBadge": "SSO required",
    "schoolSSO.enable": "Enable connection",
    "schoolSSO.disable": "Disable connection",
    "schoolSSO.enabledSuccess": "Connection enabled.",
    "schoolSSO.disabledSuccess":
      "Connection disabled. Required SSO was turned off too.",
    "schoolSSO.saveOrgIDs": "Save organization list",
    "schoolSSO.orgIDsSaved": "Organization list saved.",
    "schoolSSO.joinPolicyLabel": "When someone new signs in through SSO",
    "schoolSSO.joinInvitation": "Require an invitation",
    "schoolSSO.joinStudent": "Add automatically as a student",
    "schoolSSO.joinPolicyHint":
      "Applies only to accounts the school authenticated on a verified domain.",
    "schoolSSO.saveJoinPolicy": "Save policy",
    "schoolSSO.joinPolicySaved": "Join policy saved.",
    "schoolSSO.enforceLabel": "Require school SSO sign-in for verified domains",
    "schoolSSO.enforceHint":
      "Email addresses on verified domains can no longer use passwords, email codes or new sign-ups.",
    "schoolSSO.enforceUnavailable":
      "Enable the connection and verify at least one domain before requiring SSO.",
    "schoolSSO.enforceConfirmTitle": "Require school SSO?",
    "schoolSSO.enforceConfirmDescription":
      "Everyone with an email address on {domains} will only be able to sign in with the school's {provider} account. Passwords, email codes and new sign-ups with these addresses will be blocked.",
    "schoolSSO.enforceConfirmAdminNote":
      "If your own email is on these domains, make sure you signed in with your school account in the last 10 minutes so you don't lock yourself out.",
    "schoolSSO.enforceConfirm": "Require SSO",
    "schoolSSO.enforceOn": "School SSO is now required.",
    "schoolSSO.enforceOff": "School SSO is no longer required.",
    "schoolSSO.cancel": "Cancel",
    "schoolSSO.dialogCloseLabel": "Close dialog",
    "schoolSSO.domainsTitle": "Email domains",
    "schoolSSO.domainsEmpty": "No domain added for this connection yet.",
    "schoolSSO.domainLabel": "School email domain",
    "schoolSSO.domainHint": "For example school.edu — no @, http:// or path.",
    "schoolSSO.domainInvalid": "Enter a valid domain, for example school.edu.",
    "schoolSSO.addDomain": "Add domain",
    "schoolSSO.domainPending": "Waiting for DNS",
    "schoolSSO.domainVerified": "Verified",
    "schoolSSO.domainDisabled": "Disabled",
    "schoolSSO.verifiedAt": "Verified {time}",
    "schoolSSO.verifyDNS": "Verify DNS",
    "schoolSSO.rotate": "New verification code",
    "schoolSSO.disableDomain": "Disable",
    "schoolSSO.disableConfirmTitle": "Disable the domain {domain}?",
    "schoolSSO.disableConfirmDescription":
      "The domain will stop routing SSO sign-ins and required SSO will no longer apply to its email addresses. To use it again, add and verify it again.",
    "schoolSSO.disableConfirm": "Disable domain",
    "schoolSSO.domainVerifiedSuccess": "Domain {domain} verified.",
    "schoolSSO.domainDisabledSuccess": "Domain {domain} disabled.",
    "schoolSSO.domainCreatedSuccess":
      "Domain {domain} added. Publish the DNS TXT record below.",
    "schoolSSO.domainRotatedSuccess":
      "A new verification code was created for {domain}. The previous one no longer works.",
    "schoolSSO.challengeTitle": "DNS TXT record for {domain}",
    "schoolSSO.challengeDescription":
      "Create this TXT record at the domain's DNS provider, wait for DNS to update, then select “Verify DNS”.",
    "schoolSSO.challengeOneTime":
      "The value is shown only once, when it is created or replaced. If you lose it, use “New verification code”.",
    "schoolSSO.txtNameLabel": "Record name (host)",
    "schoolSSO.txtValueLabel": "TXT value",
    "schoolSSO.copyName": "Copy record name",
    "schoolSSO.copyValue": "Copy TXT value",
    "schoolSSO.copied": "Copied.",
    "schoolSSO.copyManual":
      "Automatic copy is unavailable. Select the text and copy it manually.",
    "schoolSSO.challengeDone": "I've saved the record",
    "schoolSSO.errorLockout":
      "To avoid locking yourself out, sign in with a school account that matches this connection within the last 10 minutes before you require SSO or change the organization list for your own email domain. Sign out, choose “Sign in with school SSO”, then try again.",
    "schoolSSO.errorDNSMismatch":
      "No matching TXT record was found yet. Check that {record} holds the latest value, wait for DNS to update (this can take a few minutes), then try again.",
    "schoolSSO.errorConflict":
      "This change conflicts with the current state: the domain may already be verified by another workspace, the provider may be off for this deployment, the connection may be disabled, or no domain is verified yet. Check and try again.",
    "schoolSSO.errorInvalid":
      "Some values are invalid. Check the domain, organization list and policy, then try again.",
    "schoolSSO.errorForbidden":
      "You no longer have permission to manage school SSO for this workspace.",
    "schoolSSO.errorNotFound":
      "The connection or domain was not found. It may have just changed; reload and try again.",
    "schoolSSO.errorRateLimited":
      "Too many attempts. Try again in {seconds} seconds.",
    "schoolSSO.errorRateLimitedGeneric":
      "Too many attempts. Please try again in a few minutes.",
    "schoolSSO.errorUnavailable":
      "School SSO or the DNS lookup is temporarily unavailable. Please try again later.",
    "schoolSSO.errorStepUp":
      "Please confirm it's you again to continue, then retry.",
    "schoolSSO.errorNetwork":
      "We could not reach the server. Check your connection and try again.",
    "schoolSSO.errorGeneric":
      "We could not complete that action. Please try again.",
    // ROOM-TOOLS-CODE-01: Classroom tools popover, Code tool, chat code cards.
    "classroomTools.trigger": "Classroom tools",
    "classroomTools.triggerActive": "On stage: {tool}",
    "classroomTools.popoverTitle": "Classroom tools",
    "classroomTools.escapeHint": "Esc to close",
    "classroomTools.groupPresent": "Present & collaborate",
    "classroomTools.groupStem": "STEM",
    "classroomTools.groupActivity": "Activities",
    "classroomTools.groupSession": "Session",
    "classroomTools.openOnStage": "Open on the stage.",
    "classroomTools.whiteboardLabel": "Whiteboard",
    "classroomTools.whiteboardDescription":
      "Draw and teach on the shared board.",
    "classroomTools.codeLabel": "Code",
    "classroomTools.codeTitle": "Code tool",
    "classroomTools.codeDescription":
      "Write, run and share code in a safe sandbox.",
    "classroomTools.code.loading": "Loading code editor…",
    "classroomTools.code.loadErrorTitle": "Couldn't load the Code tool",
    "classroomTools.code.loadErrorDescription":
      "Check your connection and try again.",
    "classroomTools.code.forbiddenTitle": "You don't have access to this tool",
    "classroomTools.code.forbiddenDescription":
      "Rejoin the class from the pre-join page.",
    "classroomTools.code.featureOff":
      "The Code tool is turned off for this environment.",
    "classroomTools.code.language": "Language",
    "classroomTools.code.run": "Run",
    "classroomTools.code.stop": "Stop",
    "classroomTools.code.runShortcut": "Run (Ctrl+Enter)",
    "classroomTools.code.stopShortcut": "Stop (Ctrl+.)",
    "classroomTools.code.more": "More code actions",
    "classroomTools.code.sendToChat": "Send to chat",
    "classroomTools.code.snippets": "Snippet library",
    "classroomTools.code.download": "Download file",
    "classroomTools.code.restoreStarter": "Restore starter template",
    "classroomTools.code.files": "Session files",
    "classroomTools.code.addFile": "Add file",
    "classroomTools.code.addFileOf": "{language} file",
    "classroomTools.code.renameFile": "Rename {name}",
    "classroomTools.code.renameLabel": "New file name",
    "classroomTools.code.renameHint":
      "Enter saves, Esc cancels. Letters, digits, . _ - only",
    "classroomTools.code.closeFile": "Close {name}",
    "classroomTools.code.closeConfirmTitle": "Close {name}?",
    "classroomTools.code.closeConfirmDescription":
      "Its content will be removed from this session. Download it first if you want to keep it.",
    "classroomTools.code.cancel": "Cancel",
    "classroomTools.code.closeConfirm": "Close file",
    "classroomTools.code.fileNameInvalid":
      "Use letters, digits, dots, underscores or hyphens (up to 64 characters).",
    "classroomTools.code.fileNameDuplicate": "A file with this name exists.",
    "classroomTools.code.fileLimit": "You've reached the {max}-file limit.",
    "classroomTools.code.sizeLimit": "All files together can't exceed {max}.",
    "classroomTools.code.usage": "{files}/{maxFiles} files · {bytes}/64 KB",
    "classroomTools.code.editorLabel": "Code editor, file {name}, {language}",
    "classroomTools.code.editorHelp":
      "Tab: indent · Esc then Tab, or Ctrl+M: leave the editor · Ctrl+Enter: run",
    "classroomTools.code.tabFocusOn": "Tab moves focus: On",
    "classroomTools.code.tabFocusOff": "Tab moves focus: Off",
    "classroomTools.code.emptyTitle": "No files yet",
    "classroomTools.code.emptyDescription":
      "Create a file or pick a template from the Snippet library.",
    "classroomTools.code.createPython": "Create a Python file",
    "classroomTools.code.draftRestored": "Your draft was restored.",
    "classroomTools.code.draftSaved": "Draft saved on this device (8 hours)",
    "classroomTools.code.draftFailed": "Couldn't save the draft on this device",
    "classroomTools.code.outputTabs": "Results area",
    "classroomTools.code.tabOutput": "Output",
    "classroomTools.code.tabStdin": "Input (stdin)",
    "classroomTools.code.tabPreview": "Preview",
    "classroomTools.code.outputRegion": "Run output",
    "classroomTools.code.outputEmpty": "Press ▶ Run to see results here.",
    "classroomTools.code.copyOutput": "Copy output",
    "classroomTools.code.clearOutput": "Clear output",
    "classroomTools.code.outputCopied": "Output copied.",
    "classroomTools.code.copyFailed": "Couldn't copy.",
    "classroomTools.code.statusPreparing": "Preparing {language}…",
    "classroomTools.code.statusDownloading":
      "Downloading {language} (≈ {size} MB, first time only)…",
    "classroomTools.code.statusInitializing": "Starting {language}…",
    "classroomTools.code.statusRunning": "Running…",
    "classroomTools.code.statusOk": "Success",
    "classroomTools.code.statusError": "Error",
    "classroomTools.code.statusTimeout": "Timed out after 5s",
    "classroomTools.code.statusTruncated": "Cut at 64 KB",
    "classroomTools.code.statusStopped": "Stopped",
    "classroomTools.code.statusCrashed": "Sandbox failed",
    "classroomTools.code.summaryOk":
      "Finished in {duration} with {lines} output lines.",
    "classroomTools.code.summaryError":
      "The program reported an error after {duration}.",
    "classroomTools.code.summaryTimeout":
      "Stopped after 5 seconds (possibly an infinite loop). You can run again right away.",
    "classroomTools.code.summaryTruncated":
      "Output was cut at 64 KB (5,000 lines at most).",
    "classroomTools.code.summaryStopped": "The program was stopped.",
    "classroomTools.code.summaryCrashed": "The sandbox failed. Run again.",
    "classroomTools.code.runtimeLoadError":
      "Couldn't download the runtime. Check your connection and try again.",
    "classroomTools.code.serverNotice":
      "Editing and sharing {language} code is ready. Compiling on an isolated server opens in a later phase; you can still download the file or send it to chat.",
    "classroomTools.code.sqlChanges": "Done. Rows changed: {count}.",
    "classroomTools.code.sqlTable": "Query result {index}",
    "classroomTools.code.sqlTruncated":
      "Showing at most 500 rows × 50 columns.",
    "classroomTools.code.stdinLabel":
      "Input for input() / sys.stdin (Python) and input() (JS)",
    "classroomTools.code.stdinHint": "{used}/16 KB · Each line is one read.",
    "classroomTools.code.previewTitle": "Web page preview",
    "classroomTools.code.previewRefresh": "Refresh",
    "classroomTools.code.previewStop": "Stop preview",
    "classroomTools.code.previewIdle":
      "Press ▶ Run on an HTML file to preview the page.",
    "classroomTools.code.previewStopped": "Preview stopped.",
    "classroomTools.code.previewNavigated":
      "The preview page navigated somewhere else, so it was stopped.",
    "classroomTools.code.previewStarted": "Showing the web page preview.",
    "classroomTools.code.previewMissing":
      "There's no HTML file to preview yet.",
    "classroomTools.code.resizeOutput": "Resize the output area",
    "classroomTools.code.collapseOutput": "Collapse output",
    "classroomTools.code.expandOutput": "Expand output",
    "classroomTools.code.compactViews": "View",
    "classroomTools.code.viewEditor": "Code",
    "classroomTools.code.sentToChat":
      "The code is in the message box. Review it, then press Send.",
    "classroomTools.code.sentToChatTruncated":
      "The code was longer than 4,000 characters and was shortened. Review it before sending.",
    "classroomTools.code.chatLocked":
      "Chat is paused or not ready, so the code wasn't added.",
    "classroomTools.code.restored":
      "Restored the starter template for {name}. Press Ctrl+Z to undo.",
    "classroomTools.code.downloaded": "Downloaded {name}.",
    "classroomTools.code.openedFromChat":
      "Opened the chat code in {name}. It has not been run.",
    "classroomTools.code.fileAdded": "Added {name}.",
    "classroomTools.code.fileClosed": "Closed {name}.",
    "classroomTools.code.languageChanged": "Switched {name} to {language}.",
    "classroomTools.code.newFileForLanguage":
      "Created the starter file {name}.",
    "classroomTools.code.sandboxFrame": "Code sandbox (hidden)",
    "classroomTools.live.modeGroup": "Code mode",
    "classroomTools.live.modeClass": "Class",
    "classroomTools.live.modeMine": "My draft",
    "classroomTools.live.modeLive": "live",
    "classroomTools.live.loading": "Loading the class code session…",
    "classroomTools.live.connection.connecting":
      "Connecting to the class code session…",
    "classroomTools.live.connection.connected":
      "Connected to the class code session.",
    "classroomTools.live.connection.reconnecting": "Reconnecting…",
    "classroomTools.live.connection.failed":
      "Lost the class code session connection.",
    "classroomTools.live.connectionError":
      "Couldn't connect to the class code session. Try again.",
    "classroomTools.live.featureOff":
      "Class coding is turned off for this environment.",
    "classroomTools.live.forbidden":
      "You don't have access to this class code session.",
    "classroomTools.live.error": "Couldn't load the class code session.",
    "classroomTools.live.notStartedTitle": "Not started",
    "classroomTools.live.notStartedDescription":
      "Your teacher hasn't started class coding yet. You can still write and run code in My draft.",
    "classroomTools.live.readyTitle": "Ready to code with the class",
    "classroomTools.live.readyDescription":
      "Everyone sees your code in real time. The files in your draft are the starting point.",
    "classroomTools.live.resumeDescription":
      "Class coding is paused. Resume it so the class sees the code again.",
    "classroomTools.live.suspendedTitle": "Paused",
    "classroomTools.live.suspendedDescription":
      "Your teacher paused class coding. You can still use My draft.",
    "classroomTools.live.closedTitle": "Ended",
    "classroomTools.live.closedDescription":
      "Class coding has ended. You can still use My draft.",
    "classroomTools.live.start": "Start class coding",
    "classroomTools.live.starting": "Starting…",
    "classroomTools.live.resume": "Resume class coding",
    "classroomTools.live.suspend": "Pause class coding",
    "classroomTools.live.close": "End class coding",
    "classroomTools.live.openMine": "Open My draft",
    "classroomTools.live.mutationError": "That didn't work. Try again.",
    "classroomTools.live.autoSwitched":
      "Your teacher started class coding — switched to Class.",
    "classroomTools.live.barLabel": "Class code session status",
    "classroomTools.live.statusView": "View only — your teacher is presenting",
    "classroomTools.live.statusEditGrant": "You can edit for a limited time",
    "classroomTools.live.statusEdit": "You can edit together",
    "classroomTools.live.statusPresent":
      "You're presenting — the class sees this code",
    "classroomTools.live.remaining": "· {time} left",
    "classroomTools.live.follow": "Follow teacher",
    "classroomTools.live.followOn": "Following the teacher.",
    "classroomTools.live.followOff": "Stopped following the teacher.",
    "classroomTools.live.fork": "Make my draft from this",
    "classroomTools.live.forked":
      "Copied into My draft. You can edit and run it.",
    "classroomTools.live.forkedPartial":
      "The class code is larger than 64 KB, so {copied} of {total} files (open file first) were copied into My draft.",
    "classroomTools.live.forkFailed": "Couldn't copy the class code.",
    "classroomTools.live.upgraded": "You can edit for a limited time.",
    "classroomTools.live.downgraded":
      "Your temporary edit access ended — back to view only.",
    "classroomTools.live.usage": "{files}/{maxFiles} files · {bytes} KB/{max}",
    "classroomTools.live.sizeLimit":
      "Size limit reached (64 KB per file, 256 KB for the class session).",
    "classroomTools.live.fileError": "Couldn't change the file. Try again.",
    "classroomTools.live.fileLast":
      "The class session needs at least one file.",
    "classroomTools.live.presenceTitle": "{name} has this file open",
    "classroomTools.live.closeConfirmDescription":
      "The file is removed from the class session for everyone.",
    "classroomTools.snippets.title": "Snippet library",
    "classroomTools.snippets.close": "Close snippet library",
    "classroomTools.snippets.search": "Search snippets",
    "classroomTools.snippets.filter": "Filter by language",
    "classroomTools.snippets.all": "All",
    "classroomTools.snippets.empty": "No matching snippets.",
    "classroomTools.snippets.loading": "Loading the snippet library…",
    "classroomTools.snippets.loadError": "Couldn't load the snippet library.",
    "classroomTools.snippets.insertNew": "Insert as new file",
    "classroomTools.snippets.insertCurrent": "Insert into current file",
    "classroomTools.snippets.inserted": "Inserted “{title}”.",
    "classroomTools.snippets.count": "{count} snippets",
    "classroomTools.library.sources": "Snippet sources",
    "classroomTools.library.sourceBuiltin": "Built-in",
    "classroomTools.library.sourcePersonal": "Mine",
    "classroomTools.library.sourceClass": "Class",
    "classroomTools.library.saveOpen": "Save to library",
    "classroomTools.library.saveMenu": "Save to snippet library…",
    "classroomTools.library.saveTitle": "Save to snippet library",
    "classroomTools.library.editTitle": "Edit snippet",
    "classroomTools.library.fieldTitle": "Title",
    "classroomTools.library.fieldDescription": "Short description (optional)",
    "classroomTools.library.fieldScope": "Visibility",
    "classroomTools.library.scopePersonal": "Personal",
    "classroomTools.library.scopeClass": "Share with the class",
    "classroomTools.library.sourceFile":
      "Content: the whole file {name} ({size}).",
    "classroomTools.library.sourceSelection":
      "Content: the selection in {name} ({size}).",
    "classroomTools.library.sourceNone": "Open a file to save it.",
    "classroomTools.library.sourceEmpty":
      "The open file is empty — nothing to save yet.",
    "classroomTools.library.replaceContent":
      "Replace content with the open code",
    "classroomTools.library.titleRequired": "Enter a title (1–120 characters).",
    "classroomTools.library.saveSubmit": "Save to library",
    "classroomTools.library.saveChanges": "Save changes",
    "classroomTools.library.saving": "Saving…",
    "classroomTools.library.saved": "Saved “{title}” to the snippet library.",
    "classroomTools.library.openNew": "Open as new file",
    "classroomTools.library.insertCurrent": "Insert into open file",
    "classroomTools.library.loadingDetail": "Loading…",
    "classroomTools.library.detailError":
      "Couldn't load the snippet. Try again.",
    "classroomTools.library.edit": "Edit",
    "classroomTools.library.editLabel": "Edit snippet “{title}”",
    "classroomTools.library.delete": "Delete",
    "classroomTools.library.deleteLabel": "Delete snippet “{title}”",
    "classroomTools.library.deleteConfirm":
      "Delete “{title}”? This can't be undone.",
    "classroomTools.library.deleted":
      "Deleted “{title}” from the snippet library.",
    "classroomTools.library.loadMore": "Load more",
    "classroomTools.library.meta": "{author} · {file} · {size}",
    "classroomTools.library.emptyPersonal":
      "No saved snippets yet. Choose “Save to library” to keep the open code.",
    "classroomTools.library.emptyClass":
      "The class has no shared snippets yet.",
    "classroomTools.library.loadError": "Couldn't load the snippet library.",
    "classroomTools.library.forbidden":
      "You don't have access to this library.",
    "classroomTools.library.featureOff":
      "The durable snippet library is turned off for this workspace.",
    "classroomTools.library.errorSnippetQuota":
      "You reached the snippet limit. Delete an old snippet, then save again.",
    "classroomTools.library.errorStorageQuota":
      "The workspace is out of code storage. Delete some snippets or drafts.",
    "classroomTools.library.errorConflict":
      "The snippet was changed elsewhere. Reopen it and try again.",
    "classroomTools.library.errorForbidden":
      "You can't do this with class snippets.",
    "classroomTools.library.errorNotFound": "The snippet no longer exists.",
    "classroomTools.library.errorInvalid":
      "Check the title (1–120 characters), description (up to 280) and content.",
    "classroomTools.library.errorTooLarge": "The content is larger than 64 KB.",
    "classroomTools.library.errorFailed": "Couldn't save. Try again.",
    "classroomTools.scratchpad.loading": "Loading your draft…",
    "classroomTools.scratchpad.saving": "Saving…",
    "classroomTools.scratchpad.saved": "Saved on the server",
    "classroomTools.scratchpad.unsaved": "Unsaved changes",
    "classroomTools.scratchpad.notSaved": "Not saved on the server",
    "classroomTools.scratchpad.conflictShort": "Draft conflict",
    "classroomTools.scratchpad.loadedFromServer":
      "Opened your draft saved on the server.",
    "classroomTools.scratchpad.conflict":
      "Your draft was updated from another tab or device. Autosave is paused.",
    "classroomTools.scratchpad.loadServer": "Load the server copy",
    "classroomTools.scratchpad.overwrite": "Overwrite with what I'm typing",
    "classroomTools.scratchpad.errorTooLarge":
      "The draft is over 256 KB, so it wasn't saved on the server. Your text is still here.",
    "classroomTools.scratchpad.errorQuota":
      "The workspace is out of code storage, so the draft wasn't saved. Your text is still here.",
    "classroomTools.scratchpad.errorUnavailable":
      "Server drafts aren't available in this room. Your code stays on this device.",
    "classroomTools.scratchpad.errorFailed":
      "Couldn't save the draft on the server. Your text is still here.",
    "classroomTools.scratchpad.share": "Send to teacher",
    "classroomTools.scratchpad.shared": "Sent to teacher · Stop sharing",
    "classroomTools.scratchpad.sharedOn":
      "Sent to your teacher. Teachers can view it (read-only) until you stop sharing.",
    "classroomTools.scratchpad.sharedOff":
      "Stopped sharing your work with teachers.",
    "classroomTools.scratchpad.shareConflict":
      "Resolve the draft conflict before sending your work.",
    "classroomTools.scratchpad.shareUnsaved":
      "The draft couldn't be saved, so it wasn't sent to your teacher.",
    "classroomTools.scratchpad.shareFailed":
      "Couldn't change sharing. Try again.",
    "classroomTools.shared.button": "Student work",
    "classroomTools.shared.buttonCount": "Student work ({count})",
    "classroomTools.shared.title": "Student work",
    "classroomTools.shared.close": "Close student work",
    "classroomTools.shared.refresh": "Refresh",
    "classroomTools.shared.hint":
      "Only work students chose to send appears here. Read-only — code never runs by itself.",
    "classroomTools.shared.loading": "Loading student work…",
    "classroomTools.shared.empty": "No student has sent work yet.",
    "classroomTools.shared.count": "{count} shared",
    "classroomTools.shared.loadError": "Couldn't load the list.",
    "classroomTools.shared.forbidden":
      "Only the room's teaching staff can view student work.",
    "classroomTools.shared.itemMeta":
      "{files} files · {language} · {size} · {time}",
    "classroomTools.shared.loadingDetail": "Loading the work…",
    "classroomTools.shared.detailError": "Couldn't load the work.",
    "classroomTools.shared.revoked": "The student stopped sharing this work.",
    "classroomTools.shared.back": "List",
    "classroomTools.shared.detailTitle": "{name}'s work",
    "classroomTools.shared.readOnly": "Read-only",
    "classroomTools.shared.files": "Student files",
    "classroomTools.shared.fileLabel": "{student}'s file {name} (read-only)",
    "classroomTools.shared.stdin": "Input (stdin)",
    "classroomTools.shared.openCopy": "Open a copy in My draft",
    "classroomTools.shared.comment": "Comment in chat",
    "classroomTools.shared.commentOpened": "Opened chat to comment for {name}.",
    "classroomTools.shared.copied":
      "Opened a copy of {name}'s work in My draft. It has not been run.",
    "classroomTools.shared.copiedPartial":
      "{name}'s work is over the limit, so {copied} of {total} files were copied into My draft. It has not been run.",
    "classroomTools.portable.export": "Export project (.json)",
    "classroomTools.portable.import": "Import project (.json)",
    "classroomTools.portable.exported": "Exported {name}.",
    "classroomTools.portable.exportFailed": "Couldn't export the project.",
    "classroomTools.portable.imported":
      "Imported {count} files into My draft. Nothing has been run.",
    "classroomTools.portable.importedPartial":
      "The project is over My draft's limit, so {copied} of {total} files were imported (open file first). Nothing has been run.",
    "classroomTools.portable.errorChecksum":
      "The project file was modified (checksum mismatch) and was refused.",
    "classroomTools.portable.errorUnsafe":
      "The project file contains unsafe keys and was refused.",
    "classroomTools.portable.errorFormat":
      "This isn't a TutorHub project file (tutorhub.code.workspace.v1).",
    "classroomTools.portable.errorTooLarge":
      "The project is over the limits (512 KB, 8 files, 64 KB per file).",
    "classroomTools.portable.errorCrypto":
      "This browser can't verify project files.",
    "classroomTools.portable.errorRead": "Couldn't read the chosen file.",
    "classroomTools.portable.errorInvalid":
      "The project file is invalid and was refused.",
    "media.chat.codeCardLabel": "{language} code",
    "media.chat.codeCopy": "Copy code",
    "media.chat.codeCopied": "Code copied.",
    "media.chat.codeOpen": "Open in Code",
    "media.chat.codeOpened":
      "Opened the code in the Code tool. It has not been run.",
    "media.chat.codeUnknownLanguage": "Code",
    // ROOM-TOOLS-FILES-01B: classroom Documents tool (ADR-0045 Slice 1).
    "classroomTools.filesLabel": "Documents",
    "classroomTools.filesTitle": "Documents tool",
    "classroomTools.filesDescription":
      "Open class PDFs and images, search them and send problems to the whiteboard.",
    "classroomTools.files.loading": "Loading the Documents tool…",
    "classroomTools.files.loadErrorTitle": "Couldn't load the Documents tool",
    "classroomTools.files.loadErrorDescription":
      "Check your connection and try again.",
    "classroomTools.files.featureOff": "The Documents tool is off",
    "classroomTools.files.featureOffDescription":
      "Your organization hasn't enabled Documents or class file uploads.",
    "classroomTools.files.forbiddenTitle": "Documents unavailable",
    "classroomTools.files.forbiddenDescription":
      "You need to be in the room to see its documents.",
    "classroomTools.files.cancel": "Cancel",
    "classroomTools.files.chat.open": "Open in Documents",
    "classroomTools.files.chat.save": "Save to document library",
    "classroomTools.files.chat.share": "Share to Chat (Page {page})",
    "classroomTools.files.chat.temporary": "Viewing an attachment from Chat",
    "classroomTools.files.chat.openFailed":
      "Couldn’t open the file in Documents. Try again.",
    "classroomTools.files.chat.saveFailed":
      "Couldn’t save the file to the library. Try again.",
    "classroomTools.files.notes.title": "Private notes",
    "classroomTools.files.notes.pagesCount": "Pages with notes: {count}",
    "classroomTools.files.notes.privacy":
      "Only you can see these · Automatically saved for 30 days",
    "classroomTools.files.notes.loading": "Loading notes…",
    "classroomTools.files.notes.saving": "Saving…",
    "classroomTools.files.notes.saved": "Saved",
    "classroomTools.files.notes.conflict":
      "These notes changed in another session. The latest version is loaded and your draft is preserved. Select Retry to save.",
    "classroomTools.files.notes.limit":
      "You’ve reached the limit for documents with private notes. Clear the notes in another document, then retry.",
    "classroomTools.files.notes.error": "Couldn’t sync your notes. Try again.",
    "classroomTools.files.notes.count": "{count}/2,000 characters",
    "classroomTools.files.notes.list": "Pages with notes",
    "classroomTools.files.notes.empty":
      "There are no notes in this document yet.",
    "classroomTools.files.notes.close": "Close private notes",
    "classroomTools.files.notes.tooLarge":
      "This note is too large to save. Shorten the text and retry.",
    "classroomTools.files.export.title": "Export study PDF",
    "classroomTools.files.export.notesError":
      "Private notes couldn’t be loaded. Retry or download with the available content.",
    "classroomTools.files.export.ink": "Include class annotations",
    "classroomTools.files.export.notes": "Include my private notes",
    "classroomTools.files.export.appendix": "Personal study notes",
    "classroomTools.files.export.loading": "Checking annotations and notes…",
    "classroomTools.files.export.working": "Creating PDF…",
    "classroomTools.files.export.download": "Download study PDF",
    "classroomTools.files.export.error":
      "Couldn’t create the study PDF. Please try again.",
    "classroomTools.files.export.inkError":
      "Class annotations couldn’t be loaded. Retry or download the PDF without annotations.",
    "classroomTools.files.library.title": "Document library",
    "classroomTools.files.library.subtitle":
      "Class documents and files shared in this room.",
    "classroomTools.files.library.close": "Close the document library",
    "classroomTools.files.library.loading": "Loading the document library…",
    "classroomTools.files.library.error": "Couldn't load the document library.",
    "classroomTools.files.library.forbidden":
      "You don't have access to this room's documents.",
    "classroomTools.files.library.emptyTitle": "No documents yet",
    "classroomTools.files.library.emptyUploader":
      "Upload a PDF or a worksheet image so the class can follow along.",
    "classroomTools.files.library.emptyViewer":
      "The teacher hasn't shared any documents in this room yet.",
    "classroomTools.files.library.listLabel": "Documents",
    "classroomTools.files.library.loadMore": "Load more",
    "classroomTools.files.library.sourceClass": "Class file",
    "classroomTools.files.library.sourceRoom": "Room file",
    "classroomTools.files.library.sourceClassShort": "Class",
    "classroomTools.files.library.sourceRoomShort": "Room",
    "classroomTools.files.library.count": "{count} documents",
    "classroomTools.files.library.kindPdf": "PDF",
    "classroomTools.files.library.kindPdfPages": "PDF · {count} pages",
    "classroomTools.files.library.kindImage": "Image",
    "classroomTools.files.library.activeContent": "Active content",
    "classroomTools.files.library.open": "Open",
    "classroomTools.files.library.openNamed": "Open {name}",
    "classroomTools.files.library.download": "Download original",
    "classroomTools.files.library.downloadNamed":
      "Download the original {name}",
    "classroomTools.files.library.downloadFailed":
      "Couldn't download the original. Try again.",
    "classroomTools.files.library.downloadForbidden":
      "You aren't allowed to download this file.",
    "classroomTools.files.library.allowStudentDownload":
      "Students may download the original",
    "classroomTools.files.library.allowStudentDownloadShort":
      "Students may download",
    "classroomTools.files.library.deleteNamed": "Remove {name} from the room",
    "classroomTools.files.library.deleteConfirm":
      "Remove this document from the room?",
    "classroomTools.files.library.deleteConfirmLabel":
      "Confirm removing {name}",
    "classroomTools.files.library.deleteAction": "Remove from room",
    "classroomTools.files.library.conflict":
      "The document just changed. The list was refreshed; try again.",
    "classroomTools.files.library.updateFailed":
      "Couldn't save the change. Try again.",
    "classroomTools.files.status.pending": "Waiting for the upload…",
    "classroomTools.files.status.processing": "Checking the file…",
    "classroomTools.files.status.rejected": "File rejected:",
    "classroomTools.files.rejected.checksum_mismatch":
      "the content doesn't match its checksum; upload it again.",
    "classroomTools.files.rejected.media_type_mismatch":
      "the real format doesn't match the file type.",
    "classroomTools.files.rejected.file_too_large_for_viewer":
      "the file is too large (PDF up to 50 MiB, images 10 MiB).",
    "classroomTools.files.rejected.pdf_encrypted":
      "the PDF is password-protected; remove the password and upload again.",
    "classroomTools.files.rejected.pdf_too_many_pages":
      "the PDF has more than 300 pages; split it.",
    "classroomTools.files.rejected.pdf_invalid":
      "the PDF is damaged or invalid.",
    "classroomTools.files.rejected.image_dimensions_exceeded":
      "the image is over 50 megapixels.",
    "classroomTools.files.rejected.image_invalid":
      "the image is damaged or invalid.",
    "classroomTools.files.rejected.unknown": "the file is invalid.",
    "classroomTools.files.upload.open": "Upload a document",
    "classroomTools.files.upload.hint":
      "Drop a PDF (≤ 50 MiB) or a PNG/JPEG/WebP image (≤ 10 MiB) here",
    "classroomTools.files.upload.choose": "Choose a file",
    "classroomTools.files.upload.scopeLegend": "Save the document in",
    "classroomTools.files.upload.scopeRoom": "This room only (30 days)",
    "classroomTools.files.upload.scopeClass": "The class library",
    "classroomTools.files.upload.allowStudentDownload":
      "Students may download the original",
    "classroomTools.files.upload.problemType":
      "Only PDF, PNG, JPEG or WebP files are accepted.",
    "classroomTools.files.upload.problemEmpty": "The file is empty.",
    "classroomTools.files.upload.problemPdfTooLarge": "The PDF is over 50 MiB.",
    "classroomTools.files.upload.problemImageTooLarge":
      "The image is over 10 MiB.",
    "classroomTools.files.upload.progressLabel": "Upload progress",
    "classroomTools.files.upload.phaseIdle": "",
    "classroomTools.files.upload.phaseChecksum": "Computing the checksum…",
    "classroomTools.files.upload.phaseReserving": "Preparing the upload…",
    "classroomTools.files.upload.phaseUploading": "Uploading",
    "classroomTools.files.upload.phaseFinalizing": "Finishing…",
    "classroomTools.files.upload.phaseComplete":
      "Uploaded. The file is being checked.",
    "classroomTools.files.upload.failed": "The upload failed. Try again.",
    "classroomTools.files.upload.forbidden":
      "You can't upload documents to this room.",
    "classroomTools.files.upload.rateLimited":
      "You're uploading too fast. Wait a moment.",
    "classroomTools.files.viewer.preparing": "Preparing the document…",
    "classroomTools.files.viewer.downloading":
      "Loading the document {percent}%",
    "classroomTools.files.viewer.downloadProgress":
      "Document download progress",
    "classroomTools.files.viewer.opening": "Opening the document…",
    "classroomTools.files.viewer.forbidden":
      "This document can't be opened (no access, or it was removed).",
    "classroomTools.files.viewer.tooLarge":
      "Files over 50 MiB can't be viewed in the room.",
    "classroomTools.files.viewer.integrity":
      "The downloaded document didn't match its checksum and was discarded.",
    "classroomTools.files.viewer.loadError": "Couldn't load the document.",
    "classroomTools.files.viewer.parseError": "This document can't be read.",
    "classroomTools.files.viewer.pageError": "This page couldn't be displayed.",
    "classroomTools.files.viewer.region":
      "Document viewer: {name}, page {page} of {count}",
    "classroomTools.files.viewer.regionImage": "Image viewer: {name}",
    "classroomTools.files.viewer.page": "Page {page}",
    "classroomTools.files.viewer.pageInput": "Page (1–{count})",
    "classroomTools.files.viewer.libraryKey":
      "{name} — open the document library",
    "classroomTools.files.viewer.zoomGroup": "Zoom",
    "classroomTools.files.viewer.zoomIn": "Zoom in",
    "classroomTools.files.viewer.zoomOut": "Zoom out",
    "classroomTools.files.viewer.zoomValue": "Zoom {percent}%",
    "classroomTools.files.viewer.fitMode": "Display mode",
    "classroomTools.files.viewer.fitWidth": "Fit width",
    "classroomTools.files.viewer.fitPage": "Fit page",
    "classroomTools.files.viewer.fitCustom": "Custom",
    "classroomTools.files.viewer.more": "More options",
    "classroomTools.files.viewer.thumbnails": "Page thumbnails",
    "classroomTools.files.viewer.showThumbnails": "Show thumbnails",
    "classroomTools.files.viewer.hideThumbnails": "Hide thumbnails",
    "classroomTools.files.search.open": "Search the document",
    "classroomTools.files.search.label": "Search the document",
    "classroomTools.files.search.placeholder": "Find text in the document…",
    "classroomTools.files.search.ignoreDiacritics": "Ignore accents",
    "classroomTools.files.search.previous": "Previous result",
    "classroomTools.files.search.next": "Next result",
    "classroomTools.files.search.close": "Close search",
    "classroomTools.files.search.scanning":
      "Searching… {scanned}/{count} pages",
    "classroomTools.files.search.none": "No results.",
    "classroomTools.files.search.results": "{count} results on {pages} pages",
    "classroomTools.files.search.scanned":
      "Scanned document: there is no text to search or read with a screen reader.",
    "classroomTools.files.links.internal": "Go to page {page}",
    "classroomTools.files.links.external": "External link: {host}",
    "classroomTools.files.links.mailto": "Email {address}",
    "classroomTools.files.links.confirmTitle": "Open an external link?",
    "classroomTools.files.links.confirmBody":
      "A link in the document will open this website in a new tab:",
    "classroomTools.files.links.confirmOpen": "Open link",
    "classroomTools.files.links.confirmMailTitle": "Open your email app?",
    "classroomTools.files.links.confirmMailBody":
      "A link in the document will start an email to:",
    "classroomTools.files.links.confirmMail": "Write email",
    "classroomTools.files.activeContent.title": "This file has active content",
    "classroomTools.files.activeContent.body":
      "“{name}” declares JavaScript, automatic actions, XFA forms or attachments. The TutorHub viewer never runs them, but the PDF app on your device might.",
    "classroomTools.files.activeContent.advice":
      "Only download it if you trust its source, and open it in a PDF reader with JavaScript turned off.",
    "classroomTools.files.activeContent.confirm": "Download anyway",
    "classroomTools.files.snippet.menu": "Send to whiteboard",
    "classroomTools.files.snippet.sendPage": "Send the current page",
    "classroomTools.files.snippet.crop": "Select a region",
    "classroomTools.files.snippet.cropLabel":
      "Region to send to the whiteboard",
    "classroomTools.files.snippet.cropHint":
      "Drag to select a region. Arrow keys move it, Shift + arrows resize it, Enter confirms, Esc cancels.",
    "classroomTools.files.snippet.cropConfirm":
      "Send this region to the whiteboard",
    "classroomTools.files.snippet.working":
      "Preparing the image for the whiteboard…",
    "classroomTools.files.snippet.tooLarge":
      "This region is still over 40 KiB after 8 compression steps. Select a smaller region.",
    "classroomTools.files.snippet.readOnly":
      "You can only view the whiteboard, so the image can't be sent.",
    "classroomTools.files.snippet.failed":
      "Couldn't create an image from this page. Try again.",
    "classroomTools.files.snippet.dismiss": "Dismiss",
    "classroomTools.files.snippet.includeInk": "Include the page's annotations",
    "classroomTools.files.present.present": "Present to class",
    "classroomTools.files.present.presentNamed": "Present {name} to class",
    "classroomTools.files.present.presentingBadge": "Presenting",
    "classroomTools.files.present.presentFailed":
      "Couldn't present this document. Try again.",
    "classroomTools.files.present.transitionFailed":
      "Couldn't update the presentation. Try again.",
    "classroomTools.files.present.modeGroup": "Documents mode",
    "classroomTools.files.present.modeClass": "Class presentation",
    "classroomTools.files.present.modePrivate": "My view",
    "classroomTools.files.present.modeLive": "live",
    "classroomTools.files.present.autoSwitched":
      "Your teacher started presenting — switched to Class presentation.",
    "classroomTools.files.present.liveBar": "Presentation status",
    "classroomTools.files.present.statusPresenter":
      "You're presenting — the class is on page {page}",
    "classroomTools.files.present.statusViewer": "Watching the teacher present",
    "classroomTools.files.present.statusEditor":
      "You can draw for a limited time",
    "classroomTools.files.present.statusLocked": "Teacher locked follow",
    "classroomTools.files.present.follow": "Follow teacher",
    "classroomTools.files.present.followLock": "Lock follow",
    "classroomTools.files.present.hidePage": "Hide page {page} from students",
    "classroomTools.files.present.showPage": "Show page {page} again",
    "classroomTools.files.present.lastPage":
      "Keep at least 1 page visible to students.",
    "classroomTools.files.present.hiddenBadge": "Hidden from students",
    "classroomTools.files.present.pageHiddenLabel":
      "Page {page} (hidden from students)",
    "classroomTools.files.present.returnToPresenter":
      "Back to teacher's page (Page {page})",
    "classroomTools.files.present.controls": "Presentation controls",
    "classroomTools.files.present.suspend": "Pause presentation",
    "classroomTools.files.present.resume": "Resume presentation",
    "classroomTools.files.present.close": "End presentation",
    "classroomTools.files.present.suspendedTitle": "The presentation is paused",
    "classroomTools.files.present.suspendedBody":
      "Students can't see the document. Resume to reopen the same page and annotations.",
    "classroomTools.files.present.documentGoneTitle":
      "The presented document is no longer in the library",
    "classroomTools.files.present.documentGoneBody":
      "The original file was deleted or expired. End this presentation.",
    "classroomTools.files.present.documentGoneViewer":
      "The presented document is no longer available.",
    "classroomTools.files.present.connecting": "Connecting annotations…",
    "classroomTools.files.present.retry": "Reconnect annotations",
    "classroomTools.files.present.upgraded":
      "Your teacher let you draw on the document.",
    "classroomTools.files.present.downgraded":
      "Your temporary drawing access ended — back to view only.",
    "classroomTools.files.ink.toolbar": "Annotation tools",
    "classroomTools.files.ink.tool.select": "Select / scroll",
    "classroomTools.files.ink.tool.pen": "Pen",
    "classroomTools.files.ink.tool.highlighter": "Highlighter",
    "classroomTools.files.ink.tool.eraser": "Eraser",
    "classroomTools.files.ink.tool.laser": "Laser pointer",
    "classroomTools.files.ink.tone.label": "Ink color",
    "classroomTools.files.ink.tone.menu": "Ink color: {name}",
    "classroomTools.files.ink.tone.yellow": "Yellow",
    "classroomTools.files.ink.tone.red": "Red",
    "classroomTools.files.ink.tone.blue": "Blue",
    "classroomTools.files.ink.tone.green": "Green",
    "classroomTools.files.ink.tone.purple": "Purple",
    "classroomTools.files.ink.tone.orange": "Orange",
    "classroomTools.files.ink.tone.black": "Black",
    "classroomTools.files.ink.tone.pink": "Pink",
    "classroomTools.files.ink.width.label": "Stroke size",
    "classroomTools.files.ink.width.menu": "Stroke size: {size}",
    "classroomTools.files.ink.width.s": "Small (S)",
    "classroomTools.files.ink.width.m": "Medium (M)",
    "classroomTools.files.ink.width.l": "Large (L)",
    "classroomTools.files.ink.undo": "Undo (Ctrl+Z)",
    "classroomTools.files.ink.redo": "Redo (Ctrl+Y)",
    "classroomTools.files.ink.clearPage":
      "Clear all annotations on page {page}",
    "classroomTools.files.ink.clearTitle":
      "Clear all annotations on page {page}?",
    "classroomTools.files.ink.clearBody":
      "Everyone's annotations on this page will be removed for the whole class.",
    "classroomTools.files.ink.clearConfirm": "Clear annotations",
    "classroomTools.files.ink.laserMark": "Teacher's laser",
    "classroomTools.files.ink.laserOf": "{name}'s laser",
    "classroomTools.files.ink.dismiss": "Dismiss",
    "classroomTools.files.ink.error.pageLimit":
      "This page has the maximum number of strokes. Erase some first.",
    "classroomTools.files.ink.error.documentLimit":
      "This document reached its annotation limit. Erase some first.",
    "classroomTools.files.ink.error.notOwned":
      "You can only erase your own strokes.",
    "classroomTools.files.ink.error.strokeTooLarge":
      "That stroke is too long. Draw a shorter one.",
    "classroomTools.files.ink.error.readOnly":
      "You're in view mode, so you can't draw.",
    "classroomTools.files.ink.error.failed":
      "Couldn't save the stroke. Try again.",
    "whiteboard.snippet.caption": "From {name} — page {page}",
    "whiteboard.snippet.captionImage": "From {name}",
    "whiteboard.snippet.pending":
      "A document snippet is waiting: it will be added when the whiteboard is ready.",
    "whiteboard.snippet.inserted":
      "Added the document snippet to the whiteboard.",
    "whiteboard.snippet.limit":
      "This whiteboard already has 12 document snippets. Remove some or open a new board.",
    "whiteboard.snippet.readOnly":
      "You can't edit this whiteboard, so the snippet wasn't added.",
    "whiteboard.snippet.tooLarge":
      "The snippet is over 40 KiB and wasn't added.",
    "whiteboard.snippet.failed": "Couldn't add the snippet. Try again.",
    "whiteboard.snippet.dismiss": "Dismiss",
    // LAVIE-01B: Lavie AI workspace in Messages.
    "lavie.entryTitle": "Lavie AI",
    "lavie.entryDescription": "Learning & teaching assistant",
    "lavie.loading": "Opening Lavie AI…",
    "lavie.capabilitiesErrorTitle": "Couldn't check Lavie AI",
    "lavie.capabilitiesErrorDescription":
      "The workspace settings didn't load. Try again.",
    "lavie.forbiddenTitle": "Lavie AI isn't turned on",
    "lavie.forbiddenDescription":
      "Your workspace hasn't turned on the Lavie AI assistant. Contact an administrator if you need it.",
    "lavie.chatLabel": "Chat with Lavie AI",
    "lavie.messagesLabel": "Conversation",
    "lavie.you": "You",
    "lavie.assistantName": "Lavie",
    "lavie.newChat": "New chat",
    "lavie.untitled": "New chat",
    "lavie.historyTitle": "Chat history",
    "lavie.historyDescription": "Your chats with Lavie.",
    "lavie.historyCollapse": "Collapse history",
    "lavie.historyExpand": "Show history",
    "lavie.studioName": "Lavie",
    "lavie.backToMessages": "Back to Messages",
    "lavie.classSpacesHeading": "Class spaces",
    "lavie.classSpacesMore": "Show more classes",
    "lavie.classSpacesLess": "Show fewer classes",
    "lavie.classSpaceHint": "New chat in {class}",
    "lavie.historyOpenDrawer": "Open chat history",
    "lavie.historyClose": "Close history",
    "lavie.historyLoading": "Loading history…",
    "lavie.historyEmpty": "No chats yet.",
    "lavie.historyError": "History didn't load.",
    "lavie.loadMore": "Show more",
    "lavie.loadingMore": "Loading more",
    "lavie.searchButton": "Search",
    "lavie.searchTitle": "Search Lavie",
    "lavie.searchDescription":
      "Find chats, classes and actions. Use the arrow keys to choose and Enter to open.",
    "lavie.searchLabel": "Search chats, classes and actions",
    "lavie.searchPlaceholder": "Search chats, classes…",
    "lavie.searchClear": "Clear search",
    "lavie.searchClearShort": "Clear",
    "lavie.searchClose": "Close search",
    "lavie.searchFilters": "Result type",
    "lavie.searchTabAll": "All",
    "lavie.searchTabChats": "Chats",
    "lavie.searchTabClasses": "Classes",
    "lavie.searchSectionChats": "Chats",
    "lavie.searchSectionClasses": "Classes",
    "lavie.searchSectionActions": "Actions",
    "lavie.searchSeeAllChats": "See all chats",
    "lavie.searchSeeAllResults": "See all results",
    "lavie.searchCurrent": "Open now",
    "lavie.searchSearching": "Searching…",
    "lavie.searchResults": "{count} results",
    "lavie.searchNoMatch": "No results for “{query}”",
    "lavie.searchNoMatchHint": "Try a shorter word or search by class name.",
    "lavie.searchChatsError": "Chats didn't load.",
    "lavie.searchChatsForbidden":
      "You don't have access to Lavie history in this workspace.",
    "lavie.searchHintMove": "Choose",
    "lavie.searchHintOpen": "Open",
    "lavie.searchHintClose": "Close",
    "lavie.groupPinned": "Pinned",
    "lavie.groupRecent": "Recents",
    "lavie.threadActions": "Options for {title}",
    "lavie.pin": "Pin",
    "lavie.unpin": "Unpin",
    "lavie.rename": "Rename",
    "lavie.renameLabel": "Chat name",
    "lavie.renameHint": "Enter to save, Esc to cancel, up to 60 characters.",
    "lavie.delete": "Delete chat",
    "lavie.deleteTitle": "Delete this chat?",
    "lavie.deleteDescription":
      "“{title}” leaves your history and is permanently removed after 30 days.",
    "lavie.deleteConfirm": "Delete",
    "lavie.cancel": "Cancel",
    "lavie.pinned": "Pinned “{title}”",
    "lavie.unpinned": "Unpinned “{title}”",
    "lavie.renamed": "Renamed to “{title}”",
    "lavie.deleted": "Chat deleted",
    "lavie.actionFailed": "The change wasn't saved. Try again.",
    "lavie.greetingMorning": "Good morning, {name}",
    "lavie.greetingAfternoon": "Good afternoon, {name}",
    "lavie.greetingEvening": "Good evening, {name}",
    "lavie.greetingMorningAnonymous": "Good morning",
    "lavie.greetingAfternoonAnonymous": "Good afternoon",
    "lavie.greetingEveningAnonymous": "Good evening",
    "lavie.suggestionsLabel": "Ideas to get started",
    "lavie.chipStudentExplain": "Explain a concept",
    "lavie.chipStudentExplainPrompt":
      "Explain the concept of … step by step, with an easy example.",
    "lavie.chipStudentHint": "Hint at a solution path",
    "lavie.chipStudentHintPrompt":
      "I'm working on this maths/physics/chemistry problem: … Hint at the next step, don't solve it all for me.",
    "lavie.chipStudentCheck": "Check my work",
    "lavie.chipStudentCheckPrompt":
      "Check my work below and point out what's wrong: …",
    "lavie.chipStudentPlan": "Plan my revision",
    "lavie.chipStudentPlanPrompt":
      "Make me a 7-day revision plan for … before the test.",
    "lavie.chipTeacherOutline": "Draft a lesson outline",
    "lavie.chipTeacherOutlinePrompt":
      "Draft a 45-minute lesson outline on … for grade … students, with goals, activities and check questions.",
    "lavie.chipTeacherQuiz": "Create tiered questions",
    "lavie.chipTeacherQuizPrompt":
      "Create 9 questions on … across three levels (recall, understanding, application), with answers.",
    "lavie.chipTeacherExample": "Real-world examples",
    "lavie.chipTeacherExamplePrompt":
      "Suggest 3 everyday examples to illustrate … in class.",
    "lavie.chipTeacherFeedback": "Constructive feedback",
    "lavie.chipTeacherFeedbackPrompt":
      "Write constructive feedback for a student whose work is: …",
    "lavie.disclaimer":
      "Lavie is an AI and can make mistakes. Check important information.",
    "lavie.composerLabel": "Message Lavie",
    "lavie.composerPlaceholder": "Ask Lavie anything…",
    "lavie.composerHint": "Enter to send, Shift + Enter for a new line.",
    "lavie.send": "Send",
    "lavie.stop": "Stop",
    "lavie.characterCount": "{count}/{limit} characters",
    "lavie.tooLong":
      "The message is over {limit} characters. Shorten it before sending.",
    "lavie.modeLabel": "Mode: {mode}",
    "lavie.modeMenuTitle": "Choose a mode",
    "lavie.modeTutor": "Tutor",
    "lavie.modeTutorDescription":
      "Guides you step by step so you solve it yourself.",
    "lavie.modeSolve": "Full solution",
    "lavie.modeSolveDescription": "A complete, step-by-step solution.",
    "lavie.modeSolveLocked":
      "Your workspace has turned off full solutions for students.",
    "lavie.modeDeep": "Deep reasoning",
    "lavie.modeDeepDescription": "Thinks longer about hard problems.",
    "lavie.modeDeepRemaining": "{count} of {limit} left today",
    "lavie.modeDeepExhausted": "None left today. Use Tutor or Full solution.",
    "lavie.offline":
      "You're offline. Your draft is kept; send it when you're back online.",
    "lavie.busyElsewhere":
      "Lavie is answering in another chat. Send when it's done.",
    "lavie.statusAnswering": "Lavie is responding…",
    "lavie.statusDone": "Lavie finished responding",
    "lavie.statusStopped": "Response stopped",
    "lavie.statusError": "Lavie ran into an error",
    "lavie.thinking": "Thinking…",
    "lavie.thinkingFor": "Thinking… {seconds}s",
    "lavie.thought": "Thought",
    "lavie.thoughtFor": "Thought for {seconds}s",
    "lavie.interrupted": "Response stopped",
    "lavie.blocked": "Lavie stopped this answer to keep you safe.",
    "lavie.retry": "Retry",
    "lavie.runErrorTitle": "Lavie couldn't answer.",
    "lavie.runErrorRetryable": "Try again in a moment.",
    "lavie.quotaTitle": "You've reached your current Lavie limit.",
    "lavie.quotaCountdown": "You can send again in {time}.",
    "lavie.quotaReady": "You can send again now.",
    "lavie.budgetExhausted":
      "Lavie is paused because this month's AI budget is used up. What you typed is kept.",
    "lavie.unavailable":
      "Lavie is under maintenance. Try again in a few minutes; what you typed is kept.",
    "lavie.featureDisabled": "Your workspace just turned off Lavie AI.",
    "lavie.conflict":
      "Lavie is still answering in this chat. Wait for it to finish.",
    "lavie.validationError":
      "This message couldn't be sent. Check it and try again.",
    "lavie.sendFailed": "Not sent. Check your connection and try again.",
    "lavie.dismiss": "Dismiss",
    "lavie.threadLoading": "Loading chat…",
    "lavie.threadErrorTitle": "The chat didn't load",
    "lavie.threadErrorDescription": "Check your connection and try again.",
    "lavie.threadMissingTitle": "Chat not found",
    "lavie.threadMissingDescription": "It may have been deleted.",
    "lavie.startNew": "Start a new chat",
    "lavie.jumpToLatest": "Jump to latest",
    "lavie.copy": "Copy",
    "lavie.copied": "Copied",
    "lavie.copyFailed": "Couldn't copy",
    "lavie.edit": "Edit",
    "lavie.editLabel": "Edit message",
    "lavie.editSend": "Send",
    "lavie.regenerate": "Retry",
    "lavie.branchLabel": "Version {index} of {total}",
    "lavie.branchPrevious": "Previous version",
    "lavie.branchNext": "Next version",
    "lavie.feedbackGood": "Good response",
    "lavie.feedbackBad": "Bad response",
    "lavie.feedbackReasonsLabel": "What went wrong?",
    "lavie.feedbackInaccurate": "Inaccurate",
    "lavie.feedbackTooShort": "Too brief",
    "lavie.feedbackOffTarget": "Not what I asked",
    "lavie.feedbackOther": "Other",
    "lavie.feedbackThanks": "Thanks for the feedback",
    "lavie.feedbackFailed": "Feedback wasn't sent",
    "lavie.imageLink": "Image: {alt}",
    "lavie.imageLinkUntitled": "External image",
    "lavie.tableLabel": "Table",
    "lavie.taskDone": "Done",
    "lavie.taskOpen": "Not done",
    "lavie.attach": "Attach files",
    "lavie.attachHint": "Images, PDF, Word, Excel, text or source code",
    "lavie.attachDisabled":
      "Your organization turned off file uploads. You can still type and ask about messages.",
    "lavie.attachments": "Attachments",
    "lavie.dropTitle": "Drop a photo of the problem or a document here",
    "lavie.dropHint": "Images, PDF, Word, Excel, text, source code",
    "lavie.fileRemove": "Remove {name}",
    "lavie.fileRetry": "Retry {name}",
    "lavie.fileQueued": "Waiting…",
    "lavie.fileReading": "Reading file…",
    "lavie.filePages": "Reading page {page}/{pages}…",
    "lavie.fileUploading": "Uploading…",
    "lavie.fileReady": "Ready",
    "lavie.fileReadyNamed": "{name} is ready",
    "lavie.fileFailedNamed": "{name}: {reason}",
    "lavie.filePageCount": "{count} pages",
    "lavie.fileScanned": "{count} scanned pages read as images",
    "lavie.fileScanSkipped":
      "Only the first {count} scanned pages are read as images.",
    "lavie.fileLastKept":
      "An edited question keeps at least one file. To drop them all, ask a new question.",
    "lavie.filesBusy":
      "Files are still being prepared. You can send once they are ready.",
    "lavie.fileKind.image": "Image",
    "lavie.fileKind.pdf": "PDF",
    "lavie.fileKind.pdf_page_image": "PDF page",
    "lavie.fileKind.document": "Word",
    "lavie.fileKind.spreadsheet": "Excel",
    "lavie.fileKind.code": "Code",
    "lavie.fileKind.text": "Text",
    "lavie.fileError.exif_metadata_present":
      "The image still has EXIF/location data, so it was refused.",
    "lavie.fileError.pdf_active_content":
      "The PDF has active content or is locked, so it cannot be read.",
    "lavie.fileError.page_limit_exceeded": "The PDF is over the 50-page limit.",
    "lavie.fileError.page_count_mismatch":
      "The page count could not be confirmed. Save the PDF again and retry.",
    "lavie.fileError.checksum_mismatch":
      "The file changed while uploading. Please retry.",
    "lavie.fileError.unsupported_media_type":
      "This format is not supported or the file is damaged.",
    "lavie.fileError.invalid_extracted_text":
      "No readable text was found in this file.",
    "lavie.fileError.image_dimensions_exceeded":
      "The image is too large to process.",
    "lavie.fileError.size_limit_exceeded":
      "The file is too large (PDF 25 MB, other files 10 MB).",
    "lavie.fileError.quota_exceeded":
      "Upload limit reached. Try again in a few minutes.",
    "lavie.fileError.storage_unavailable":
      "File storage is temporarily unavailable. Try again later.",
    "lavie.fileError.uploads_disabled":
      "Your organization turned off file uploads.",
    "lavie.fileError.version_conflict":
      "The file expired or changed. Remove it and attach it again.",
    "lavie.fileError.network":
      "Upload failed. Check your connection and retry.",
    "lavie.fileError.empty_file": "The file is empty.",
    "lavie.fileError.not_utf8": "The file is not valid UTF-8 text.",
    "lavie.fileError.pdf_encrypted":
      "The PDF is password-protected and cannot be read.",
    "lavie.fileError.archive_invalid": "The Word/Excel file is damaged.",
    "lavie.fileError.archive_too_large":
      "The Word/Excel file is too large once unpacked.",
    "lavie.fileError.limit_images": "Up to 4 images per question.",
    "lavie.fileError.limit_documents":
      "Up to 5 documents or code files per question.",
    "lavie.fileError.limit_total_images":
      "Up to 8 images per question, scanned PDF pages included.",
    "lavie.fileError.limit_total": "Up to 12 files per question.",
    "lavie.quoteLabel": "Quoted from a conversation",
    "lavie.quoteCode": "Code block",
    "lavie.quoteRemove": "Remove quote",
    "lavie.quoteKeep": "Keep quote",
    "lavie.quoteUnavailable":
      "The quoted message was recalled or is no longer available.",
    "lavie.sourcesMissing":
      "An attached file expired or is no longer available. Remove it and attach it again.",
    "lavie.attachmentOpen": "View image {name}",
    "lavie.attachmentLoading": "Loading image…",
    "lavie.attachmentFailed": "Could not load the image",
    "lavie.attachmentReload": "Reload image {name}",
    "lavie.attachmentDownload": "Download {name}",
    "lavie.attachmentDownloadFailed": "Could not download the file. Try again.",
    "lavie.attachmentExpired": "No longer stored",
    "lavie.lightboxTitle": "Attached image",
    "lavie.lightboxClose": "Close image",
    "lavie.lightboxZoomIn": "Actual size",
    "lavie.lightboxZoomOut": "Fit to window",
    "lavie.editAttachments": "Files of the question",
    "lavie.artifactsTitle": "Artifacts",
    "lavie.artifactCreating": "Creating: {title}…",
    "lavie.artifactVersion": "v{version}",
    "lavie.artifactVersionLatest": "v{version} (latest)",
    "lavie.artifactIncomplete": "Incomplete — source only",
    "lavie.artifactInterrupted": "Stopped while being created",
    "lavie.artifactTypeMermaid": "Mermaid diagram",
    "lavie.artifactTypeMarkdown": "Document",
    "lavie.artifactTypeCode": "{language} code",
    "lavie.artifactTypeCodePlain": "Source code",
    "lavie.artifactTypeQuiz": "Quiz",
    "lavie.artifactClose": "Close Artifacts",
    "lavie.artifactDrawerDescription":
      "Preview, source and versions of the artifact. Press Escape to close.",
    "lavie.artifactLoading": "Loading the artifact…",
    "lavie.artifactErrorTitle": "Couldn't load the artifact",
    "lavie.artifactErrorDescription": "Check your connection and try again.",
    "lavie.artifactForbiddenTitle": "You can't view this artifact",
    "lavie.artifactForbiddenDescription":
      "Artifacts are only shown in your own Lavie conversations.",
    "lavie.artifactMissingTitle": "Artifact not found",
    "lavie.artifactMissingDescription":
      "This version was deleted or no longer belongs to the conversation.",
    "lavie.artifactSwitchLabel": "Artifact",
    "lavie.artifactVersionLabel": "Version",
    "lavie.artifactOldVersion": "You're viewing an older version (v{version}).",
    "lavie.artifactBackToLatest": "Back to latest",
    "lavie.artifactToolbar": "Artifact tools",
    "lavie.artifactViewsLabel": "View",
    "lavie.artifactTabPreview": "Preview",
    "lavie.artifactTabSource": "Source",
    "lavie.artifactViewport": "Viewport",
    "lavie.artifactViewportDesktop": "Desktop",
    "lavie.artifactViewportTablet": "Tablet (768px)",
    "lavie.artifactViewportMobile": "Mobile (375px)",
    "lavie.artifactReload": "Reload",
    "lavie.artifactStop": "Stop preview",
    "lavie.artifactRestart": "Run again",
    "lavie.artifactStopped": "Preview stopped.",
    "lavie.artifactFullscreen": "Full screen",
    "lavie.artifactFullscreenClose": "Exit full screen",
    "lavie.artifactFullscreenDescription": "Press Escape to exit full screen.",
    "lavie.artifactInFullscreen": "The preview is open in full screen.",
    "lavie.artifactCopySource": "Copy source",
    "lavie.artifactExport": "Export",
    "lavie.artifactExportAs": "Download {format}",
    "lavie.artifactExportNeedsPreview": "Open the preview to export",
    "lavie.artifactExported": "Downloaded {name}.",
    "lavie.artifactExportFailed": "Couldn't export the file. Please try again.",
    "lavie.artifactPrinting": "Opening the print dialog to save a PDF…",
    "lavie.artifactInvalidNotice":
      "This artifact is incomplete, so it isn't run; only its source is shown.",
    "lavie.artifactStreaming": "Lavie is writing this artifact…",
    "lavie.artifactFrameTitle": "Isolated preview of {title}",
    "lavie.artifactRendering": "Rendering…",
    "lavie.artifactRenderError": "Couldn't render: {message}",
    "lavie.artifactEscaped":
      "The preview was stopped because the artifact tried to leave its sandbox.",
    "lavie.artifactRuntimeError": "Runtime error (line {line}): {message}",
    "lavie.artifactRuntimeErrorNoLine": "Runtime error: {message}",
    "lavie.artifactRunnerLabel": "Run the code",
    "lavie.artifactRunnerFrame": "Isolated code runner",
    "lavie.artifactRun": "Run",
    "lavie.artifactRunStop": "Stop",
    "lavie.artifactRunIdle": "Press Run to run the code in an isolated runner.",
    "lavie.artifactRunPreparingFirst":
      "Loading the runtime (about {size} MB the first time)…",
    "lavie.artifactRunPreparing": "Loading the runtime… {percent}%",
    "lavie.artifactRunRunning": "Running…",
    "lavie.artifactRunOk": "Finished in {duration}.",
    "lavie.artifactRunError": "The program reported an error.",
    "lavie.artifactRunTimeout": "Stopped: ran longer than {seconds} seconds.",
    "lavie.artifactRunStopped": "Stopped.",
    "lavie.artifactRunCrashed": "The runner crashed. Please try again.",
    "lavie.artifactRunRuntimeError":
      "Couldn't load the runtime. Check your connection and try again.",
    "lavie.artifactRunNoOutput": "(No output)",
    "lavie.artifactRunTruncated":
      "The output was cut (at most 64 KB / 1,000 lines).",
    "lavie.artifactStdin": "Input (stdin)",
    "lavie.artifactOutput": "Run output",
    "lavie.artifactSqlTable": "Query result {index}",
    "lavie.artifactSqlChanges": "{count} rows changed.",
    "lavie.quizCheck": "Check answers",
    "lavie.quizReset": "Try again",
    "lavie.quizScore": "{correct}/{total} correct",
    "lavie.quizCorrect": "Correct",
    "lavie.quizWrong": "Not quite.",
    "lavie.quizAnswer": "Answer: {answer}",
    "lavie.quizAnswerKey": "Answer key",
    "lavie.quizYourAnswer": "Your answer",
    "lavie.quizMultipleHint": "Select all that apply.",
    "lavie.quizInvalid":
      "The quiz isn't in a valid format, so it can't be shown.",
    "lavie.citeDocument": "Class document",
    "lavie.citePage": "· p. {page}",
    "lavie.citePending": "{name}, page {page} (being verified)",
    "lavie.citeOpen": "Open {name} at page {page}",
    "lavie.threadClass": "Class: {class}",
    "lavie.classFree": "Free chat",
    "lavie.classFreeDescription": "Not tied to a class",
    "lavie.classPickerTitle": "Ask within which class?",
    "lavie.classPickerLabel": "Conversation class: {class}",
    "lavie.classRoleStaff": "Teacher",
    "lavie.classRoleStudent": "Student",
    "lavie.classLockLocked": "Exam lock on",
    "lavie.classLockHints": "Hints only (exam time)",
    "lavie.classesLoading": "Loading your classes…",
    "lavie.classesError": "Couldn't load your classes.",
    "lavie.classesEmpty": "You have no active classes yet.",
    "lavie.classMissing":
      "This class can't be used with Lavie (it is closed or you are no longer in it). The conversation will be a free chat.",
    "lavie.classDocsShort": "Class files",
    "lavie.classDocsButton": "Choose class PDF documents",
    "lavie.classDocsButtonCount": "Class PDF documents: {count} chosen",
    "lavie.classDocsHint":
      "Lavie answers from the class PDFs and cites the exact page",
    "lavie.classDocsTitle": "PDF documents of {class}",
    "lavie.classDocsDescription":
      "Choose up to {limit} PDFs for Lavie to answer from, with page citations.",
    "lavie.classDocsListLabel": "Class PDF documents",
    "lavie.classDocsLoading": "Loading class documents…",
    "lavie.classDocsEmptyTitle": "No PDF documents in this class",
    "lavie.classDocsEmptyDescription":
      "Teachers can upload PDFs in the class Files section.",
    "lavie.classDocsErrorTitle": "Couldn't load class documents",
    "lavie.classDocsErrorDescription": "Check your connection and try again.",
    "lavie.classDocsForbiddenTitle": "You can't view this class's documents",
    "lavie.classDocsForbiddenDescription":
      "You may no longer be in the class, or it has been closed.",
    "lavie.classDocsCount": "{count}/{limit} chosen",
    "lavie.classDocsDone": "Done",
    "lavie.classDocsClose": "Close the document list",
    "lavie.classDocsFull": "{limit} files already chosen",
    "lavie.classDocsSelected": "Class documents for this question",
    "lavie.classDocsProblem":
      "A class document couldn't be read: retry or remove it before sending.",
    "lavie.classDocNoPages":
      "Older file without a page count; not usable with Lavie yet",
    "lavie.classDocIndexed": "Indexed",
    "lavie.classDocReadHere": "Read on this device",
    "lavie.classDocDownloading": "Downloading {percent}%…",
    "lavie.classDocCancel": "Stop reading {name}",
    "lavie.classDocError.forbidden": "You can no longer view this file",
    "lavie.classDocError.tooLarge":
      "The file is too large to read on this device",
    "lavie.classDocError.integrity":
      "The downloaded file didn't match; try again",
    "lavie.classDocError.network": "Connection lost while downloading",
    "lavie.classDocError.parse":
      "Couldn't read the PDF (password-protected or damaged)",
    "lavie.classDocError.error": "Couldn't read the file; try again",
    "lavie.pdfLoading": "Opening the document…",
    "lavie.pdfDownloading": "Downloading the document… {percent}%",
    "lavie.pdfClose": "Close the document",
    "lavie.pdfDescription": "A PDF of {class}, opened at the cited page",
    "lavie.pdfErrorTitle": "Couldn't open the document",
    "lavie.pdfForbiddenTitle": "You can't view this document",
    "lavie.pdfForbiddenDescription":
      "It was removed from the class, or you are no longer in the class.",
    "lavie.pdfError.forbidden": "You can't view this document.",
    "lavie.pdfError.tooLarge":
      "The document is too large to open in the browser.",
    "lavie.pdfError.integrity":
      "The downloaded document didn't match the server copy.",
    "lavie.pdfError.network": "Connection lost while downloading the document.",
    "lavie.pdfError.error": "Something went wrong while opening the document.",
    "lavie.examLocked":
      "🔒 {class} is in exam time — Lavie is locked for {time}",
    "lavie.examLockedGeneric":
      "🔒 One of your classes is in exam time — Lavie is locked for {time}",
    "lavie.examLockedAnnounce":
      "{class} is in exam time and Lavie is locked. What you typed is kept.",
    "lavie.examLockedFailure":
      "Lavie is locked for exam time. What you typed is kept.",
    "lavie.solveDisabledNotice":
      "This class doesn't allow full solutions: Lavie switched to Tutor. Send your question again.",
    "lavie.solveLockedExam":
      "{class} is in exam time: Lavie gives hints only, no full solutions.",
    "lavie.solveLockedClass":
      "{class} lets Lavie give step-by-step hints only, no full solutions.",
    "lavie.solveLockedServer":
      "The class turned full solutions off for students.",
    "lavie.policyButton": "Lavie policy",
    "lavie.policyButtonHint": "Lavie policy of {class}",
    "lavie.policyTitle": "Lavie policy · {class}",
    "lavie.policyDescription":
      "Applies to the class's students in every Lavie conversation. Teachers and class managers are not limited.",
    "lavie.policyLoading": "Loading the class policy…",
    "lavie.policyClose": "Close the policy",
    "lavie.policyErrorTitle": "Couldn't load the policy",
    "lavie.policyErrorDescription": "Check your connection and try again.",
    "lavie.policyForbiddenTitle":
      "Only class teachers or managers can change the policy",
    "lavie.policyForbiddenDescription": "You don't manage this class.",
    "lavie.policyFullSolutions": "Allow full solutions for students",
    "lavie.policyFullSolutionsHint":
      "When off, Lavie gives the class's students step-by-step hints only; teachers keep Full solution.",
    "lavie.policyLockTitle": "Exam lock",
    "lavie.policyLockOff": "Off",
    "lavie.policyLockOffHint": "Lavie works as usual.",
    "lavie.policyLockHints": "Hints only",
    "lavie.policyLockHintsHint":
      "Students can still ask, but Lavie gives no full solutions.",
    "lavie.policyLockLocked": "Lock Lavie",
    "lavie.policyLockLockedHint":
      "The class's students can't send Lavie any question until the end time.",
    "lavie.policyLockActiveLocked": "Lavie is locked until {time}.",
    "lavie.policyLockActiveHints": "Lavie gives hints only until {time}.",
    "lavie.policyPresetsLabel": "Quick lock for",
    "lavie.policyPreset": "{minutes} min",
    "lavie.policyUntil": "Ends at",
    "lavie.policyUntilHint": "In your device's time.",
    "lavie.policyUntilMissing": "Choose when the lock ends.",
    "lavie.policyUntilPast": "The end time must be in the future.",
    "lavie.policyUnlockNow": "Unlock now",
    "lavie.policyInstructions": "Class instructions for Lavie",
    "lavie.policyInstructionsPlaceholder":
      "For example: Always ask students to explain their approach before giving a hint.",
    "lavie.policyInstructionsCount": "{count}/{limit} bytes.",
    "lavie.policyInstructionsHint":
      "Don't include students' personal details; Lavie applies these instructions to every conversation in the class.",
    "lavie.policyInstructionsTooLong":
      "The instructions are longer than {limit} UTF-8 bytes.",
    "lavie.policySave": "Save policy",
    "lavie.policySaving": "Saving…",
    "lavie.policySaved": "The class policy was saved.",
    "lavie.policySaveError.conflict":
      "Someone else just changed the policy. The latest version was loaded; review it and save again.",
    "lavie.policySaveError.forbidden":
      "You can no longer change this class's policy.",
    "lavie.policySaveError.invalid":
      "The policy is invalid, or the instructions were refused by the safety filter.",
    "lavie.policySaveError.unavailable":
      "Lavie is busy and couldn't save. Try again later.",
    "lavie.policySaveError.network":
      "Connection lost; nothing was saved. Try again.",
    "lavie.indexTitle": "AI index for class PDF documents",
    "lavie.indexHint":
      "Index once so students can ask about a document without downloading the whole file. The text is read on your device.",
    "lavie.indexNone": "Not indexed · {pages} pages",
    "lavie.indexState": "Indexed {indexed}/{pages} pages",
    "lavie.indexDone": "Indexed {count} pages",
    "lavie.indexSaving": "Saving the index (batch {batch}/{batches})…",
    "lavie.indexSaveFailed": "Couldn't save the index; try again",
    "lavie.indexRun": "Build AI index",
    "lavie.indexUpdate": "Update",
    "lavie.indexRunFor": "Build the AI index for {name}",
    "lavie.indexUpdateFor": "Update the AI index for {name}",
    "lavie.indexCancel": "Cancel",
    "lavie.shareTurn": "Send to teacher / Share",
    "lavie.shareArtifact": "Add to class / Share",
    "lavie.shareArtifactHint": "Send this version into a conversation",
    "lavie.shareTurnTitle": "Send this Q&A to a teacher / Share",
    "lavie.shareArtifactTitle": "Add “{title}” to a class / Share",
    "lavie.shareDescription":
      "Recipients see a snapshot of the question and answer (or the artifact). Your Lavie conversation stays private.",
    "lavie.shareLoading": "Opening sharing…",
    "lavie.shareClose": "Close sharing",
    "lavie.shareSearch": "Search conversations",
    "lavie.shareTargetsLabel": "Send to conversation",
    "lavie.shareTargetsLoading": "Loading conversations…",
    "lavie.shareTargetsMore": "Load more conversations",
    "lavie.shareTargetsEmptyTitle": "No matching conversations",
    "lavie.shareTargetsEmptyDescription":
      "You can send only to direct or class conversations you can post in.",
    "lavie.shareTargetsNoMatch": "No conversation matches your search.",
    "lavie.shareTargetsErrorTitle": "Couldn't load conversations",
    "lavie.shareTargetsErrorDescription":
      "Check your connection and try again.",
    "lavie.shareForbiddenTitle": "Messaging is unavailable",
    "lavie.shareForbiddenDescription":
      "Messaging is turned off in this workspace.",
    "lavie.shareOwnClass": "This conversation's class",
    "lavie.shareNote": "Note (optional)",
    "lavie.shareNotePlaceholder":
      "For example: I don't get step 2, could you take a look?",
    "lavie.shareNoteCount": "{count}/{limit} characters",
    "lavie.sharePin": "Pin to the top of the conversation",
    "lavie.shareCancel": "Cancel",
    "lavie.shareSend": "Send",
    "lavie.shareSending": "Sending…",
    "lavie.shareDone": "Sent to “{title}”.",
    "lavie.shareOpen": "Open conversation",
    "lavie.shareError.missing":
      "This can no longer be shared (it was deleted or isn't finished).",
    "lavie.shareError.forbidden": "You can't send to this conversation.",
    "lavie.shareError.invalid":
      "The note is invalid or was refused by the safety filter.",
    "lavie.shareError.rateLimited":
      "You're sending too fast; try again in a few minutes.",
    "lavie.shareError.unavailable": "Couldn't send; try again later.",
    "lavie.shareError.network": "Connection lost; nothing was sent. Try again.",
    "lavie.shareArtifactOmitted": "(Artifact not included in this share)",
    "lavie.shareImageOmitted":
      "(AI-generated illustration not included in this share)",
    "lavie.shareViewerLoading": "Loading shared content…",
    "lavie.shareViewerClose": "Close",
    "lavie.shareViewerDescription": "A read-only snapshot from Lavie AI.",
    "lavie.shareViewerNote": "Note",
    "lavie.shareViewerQuestion": "Question",
    "lavie.shareViewerAnswer": "Lavie's answer",
    "lavie.shareViewerMissingTitle": "This content was recalled",
    "lavie.shareViewerMissingDescription":
      "The sender recalled or deleted this content.",
    "lavie.shareViewerForbiddenTitle": "Lavie AI is turned off",
    "lavie.shareViewerForbiddenDescription":
      "This workspace doesn't have Lavie AI on, so the content can't be shown.",
    "lavie.shareViewerErrorTitle": "Couldn't load the content",
    "lavie.shareViewerErrorDescription": "Check your connection and try again.",
    "lavie.shareViewerIntegrity":
      "The content doesn't match what was shared, so it won't run.",
    "lavie.classroomAskTitle": "Lavie AI for this class",
    "lavie.classroomAskDescription":
      "Ask Lavie about the class PDFs, with page citations.",
    "lavie.classroomAsk": "Ask Lavie about this class",
    "lavie.classroomPolicy": "Class Lavie policy",
    "lavie.speak": "Listen to the answer",
    "lavie.speakStop": "Stop reading",
    "lavie.speakSpeed": "Reading speed: {speed}",
    "lavie.speakSpeedTitle": "Reading speed",
    "lavie.speakBlocked": "This content can't be read aloud.",
    "lavie.speakFailed": "The audio couldn't play. Please try again.",
    "lavie.speakQuota":
      "Reading aloud is paused for now. Please try again later.",
    "lavie.speakUnavailable":
      "Reading aloud is temporarily unavailable. Please try again later.",
    "lavie.dictate": "Dictate",
    "lavie.talk": "Live voice",
    "lavie.dictationStarting": "Turning on the microphone…",
    "lavie.dictationRecording":
      "Recording. Choose Confirm recording to turn it into text, or press Escape to cancel.",
    "lavie.dictationElapsed": "Recording time",
    "lavie.dictationCancel": "Cancel recording",
    "lavie.dictationConfirm": "Confirm recording",
    "lavie.dictationTranscribing": "Turning speech into text…",
    "lavie.dictationCancelTranscribe": "Cancel speech to text",
    "lavie.dictationEmpty": "Lavie couldn't hear any words. Please try again",
    "lavie.dictationInserted": "Your words were added to the message box.",
    "lavie.micDenied":
      "Lavie isn't allowed to use the microphone. Select the lock icon next to the page address, allow Microphone, then try again.",
    "lavie.micMissing":
      "No microphone was found. Connect or turn on a microphone, then try again.",
    "lavie.micBusy":
      "Another app is using the microphone. Close it, then try again.",
    "lavie.micUnsupported":
      "This browser can't record audio. Use a recent Chrome, Edge, Firefox or Safari.",
    "lavie.micTryAgain": "Try the microphone again",
    "lavie.voiceBadAudio":
      "That audio format isn't supported. Please record again.",
    "lavie.voiceBlocked": "This content isn't allowed.",
    "lavie.voiceBusy":
      "Wait for Lavie to finish answering before starting live voice.",
    "lavie.voiceDisabled": "Voice is turned off for this account.",
    "lavie.voiceExamLocked": "Voice is paused while your class has an exam.",
    "lavie.voiceMissing": "This conversation or voice session wasn't found.",
    "lavie.voiceNetwork":
      "Couldn't reach the server. Check your connection and try again.",
    "lavie.voiceQuota": "You're out of voice time. Please try again later.",
    "lavie.voiceQuotaRetry":
      "You're out of voice time. You can try again in {time}.",
    "lavie.voiceQuotaExhausted":
      "You've used today's voice time. It renews in {time}.",
    "lavie.voiceQuotaExhaustedToday": "You've used today's voice time.",
    "lavie.voiceSessionActive":
      "Another voice call is open. End it, then try again.",
    "lavie.voiceTooLong": "The recording is too long. Keep it under 2 minutes.",
    "lavie.voiceUnavailable":
      "Voice is temporarily unavailable. Please try again in a few minutes.",
    "lavie.voiceUsageLoading": "Loading your remaining voice time…",
    "lavie.liveLoading": "Opening live voice…",
    "lavie.liveTitle": "Live voice with Lavie",
    "lavie.liveDisclosure":
      "Lavie is an AI · No audio is kept, only the text transcript",
    "lavie.liveModeLabel": "Answer mode",
    "lavie.liveVoiceLabel": "Lavie's voice",
    "lavie.liveAllowance": "This call can last up to {time}.",
    "lavie.liveStart": "Start talking",
    "lavie.liveStageLabel": "Call with Lavie",
    "lavie.livePhaseConnecting": "Connecting…",
    "lavie.livePhaseListening": "Listening…",
    "lavie.livePhaseThinking": "Lavie is thinking…",
    "lavie.livePhaseSpeaking": "Lavie is speaking…",
    "lavie.liveCaptions": "Live captions",
    "lavie.liveCaptionsEmpty": "Start talking and captions will appear here.",
    "lavie.liveYou": "You",
    "lavie.liveLavie": "Lavie",
    "lavie.liveMute": "Mute microphone",
    "lavie.liveUnmute": "Unmute microphone",
    "lavie.liveInterrupt": "Interrupt",
    "lavie.liveEnd": "End call",
    "lavie.liveTimerLabel": "Call time",
    "lavie.liveSaving": "Saving the transcript…",
    "lavie.liveSaved": "The call transcript was saved.",
    "lavie.liveSavedAnnounce":
      "The call transcript was saved to the conversation.",
    "lavie.liveSaveFailed": "The transcript isn't saved yet.",
    "lavie.liveSaveRetry": "Save the transcript again",
    "lavie.liveDiscard": "Close without saving",
    "lavie.liveFailed": "The call couldn't start.",
    "lavie.liveClose": "Close",
    "lavie.liveCloseCall": "Close and end the call",
    "lavie.toolsLabel": "Python calculations",
    "lavie.toolRunning": "Analyzing the data with Python…",
    "lavie.toolCompleted": "Analyzed the data with Python",
    "lavie.toolError": "The Python calculation did not finish",
    "lavie.toolTimedOut": "The Python calculation ran out of time",
    "lavie.toolRound": "Round {round}/3",
    "lavie.toolDuration": "{seconds} s",
    "lavie.toolPurpose": "Purpose",
    "lavie.toolCode": "Python code",
    "lavie.toolStdout": "Printed output",
    "lavie.toolStderr": "Error messages",
    "lavie.toolNoOutput": "The program printed nothing.",
    "lavie.toolTruncated":
      "The output was too long, so only its beginning was kept (at most 64 KiB of output, 16 KiB of errors).",
    "lavie.toolSubmitFailed":
      "The result could not be sent to Lavie; the answer may stop early.",
    "lavie.toolCancelled": "The calculation was stopped.",
    "lavie.toolFrameTitle": "Lavie Python sandbox",
    "lavie.imageToggle": "Create image",
    "lavie.imageToggleLabel": "Create an AI illustration",
    "lavie.imageChip": "Create image · {ratio}",
    "lavie.imageOff": "Turn off image mode",
    "lavie.imageRatioLabel": "Aspect ratio",
    "lavie.imageRatioSquare": "Square",
    "lavie.imageRatioLandscape": "Landscape",
    "lavie.imageRatioPortrait": "Portrait",
    "lavie.imageRemaining": "{count} of {limit} images left today",
    "lavie.imagePlaceholder": "Describe the illustration you want…",
    "lavie.imageNeedsText": "Describe the picture you want before sending.",
    "lavie.imageLockedExam": "Images can't be created during an exam.",
    "lavie.imageLockedBusy": "Wait until Lavie finishes answering.",
    "lavie.imageUsageLoading": "Loading how many images are left…",
    "lavie.imageQuotaExhausted":
      "You've used all {limit} images for today. More are available at {time}.",
    "lavie.imageQuotaExhaustedToday":
      "You've used all your images for today. Try again tomorrow.",
    "lavie.imageModeOn": "Image mode is on, ratio {ratio}.",
    "lavie.imageModeOff": "Image mode is off.",
    "lavie.imageGenerating": "Creating the illustration…",
    "lavie.imageBadge": "AI-generated",
    "lavie.imageAlt": "AI-generated illustration, ratio {ratio}",
    "lavie.imageMeta": "{width}×{height} px · {ratio} · {size}",
    "lavie.imageOpen": "Enlarge the AI-generated image",
    "lavie.imageLoading": "Loading the AI-generated image…",
    "lavie.imageLoadFailed": "The image could not be loaded.",
    "lavie.imageReload": "Reload the AI-generated image",
    "lavie.imageDownload": "Download PNG",
    "lavie.imageDownloadLabel": "Download the AI-generated image (PNG)",
    "lavie.imageDownloadFailed":
      "The image could not be downloaded. Try again.",
    "lavie.imageRegenerate": "Regenerate",
    "lavie.imageRegenerateLabel": "Regenerate the image at {ratio}",
    "lavie.imageEdit": "Edit",
    "lavie.imageEditLabel": "Edit the description and create a new image",
    "lavie.imageEditReady":
      "The description is in the message box and {ratio} image mode is on.",
    "lavie.imageLightboxTitle": "AI-generated image · {ratio}",
    "lavie.imageLightboxClose": "Close image",
    "lavie.imageSuggestionConfirm": "Create the illustration",
    "lavie.imageSuggestionLabel":
      "Create the illustration: put the question in the message box and turn on image mode",
    // LAVIE-07B: skills, class action proposals, memory and notebook.
    "lavie.skillsLabel": "Lavie skills used",
    "lavie.skillSchedule": "Upcoming schedule",
    "lavie.skillClasses": "Your classes",
    "lavie.skillBoard": "Class pins & polls",
    "lavie.skillCount": "{count} items",
    "lavie.skillDenied": "no permission",
    "lavie.skillFailed": "could not read",
    "lavie.actionKindAnnouncement": "Proposed class announcement",
    "lavie.actionKindPoll": "Proposed poll",
    "lavie.actionKindSession": "Proposed class session",
    "lavie.actionPending": "Awaiting your confirmation",
    "lavie.actionConfirmed": "✓ Confirmed",
    "lavie.actionDismissed": "Dismissed",
    "lavie.actionTarget": "Class: {class}",
    "lavie.actionTargetUnknown": "This class is no longer in your list",
    "lavie.actionEdit": "Edit",
    "lavie.actionEditCancel": "Cancel edit",
    "lavie.actionConfirm": "Confirm",
    "lavie.actionConfirming": "Confirming…",
    "lavie.actionDismiss": "Dismiss",
    "lavie.actionDismissing": "Dismissing…",
    "lavie.actionConfirmedAnnounce": "Action proposal confirmed.",
    "lavie.actionDismissedAnnounce": "Action proposal dismissed.",
    "lavie.actionOpenClass": "Open class",
    "lavie.actionOpenCalendar": "Open calendar",
    "lavie.actionPinned": "Pinned when posted",
    "lavie.actionPollNote": "Anonymous poll · Pick 1 option",
    "lavie.actionTimezone": "Times in {zone}",
    "lavie.actionFieldTitleOptional": "Title (optional)",
    "lavie.actionFieldContent": "Content",
    "lavie.actionFieldPin": "Pin to the top of the class",
    "lavie.actionFieldQuestion": "Question",
    "lavie.actionFieldOptions": "Options ({min}–{max})",
    "lavie.actionFieldOption": "Option {index}",
    "lavie.actionOptionAdd": "Add option",
    "lavie.actionOptionRemove": "Remove option {index}",
    "lavie.actionFieldSessionTitle": "Session title",
    "lavie.actionFieldStart": "Starts",
    "lavie.actionFieldEnd": "Ends",
    "lavie.actionProblemTitle":
      "Title up to 120 characters (a session needs a title).",
    "lavie.actionProblemContent": "Content needs 1–3000 characters.",
    "lavie.actionProblemQuestion": "The question needs 1–200 characters.",
    "lavie.actionProblemOption": "Each option needs 1–120 characters.",
    "lavie.actionProblemOptionCount": "Use 2 to 10 options.",
    "lavie.actionProblemOptionDuplicate": "Options must be different.",
    "lavie.actionProblemStart": "The start time is not valid.",
    "lavie.actionProblemEnd": "The end time is not valid.",
    "lavie.actionProblemRange":
      "The end must be after the start, within 24 hours.",
    "lavie.actionErrorForbidden":
      "You do not have permission to do this in the class.",
    "lavie.actionErrorExam":
      "The class is in an exam, so this proposal cannot be decided yet.",
    "lavie.actionErrorDecided": "This proposal was already decided.",
    "lavie.actionErrorConflict":
      "This could not be done because of a conflict (overlapping schedule or pin limit). Edit it and try again.",
    "lavie.actionErrorBlocked":
      "The safety filter blocked this content. Edit it and try again.",
    "lavie.actionErrorInvalid":
      "Some fields are not valid. Check them and try again.",
    "lavie.actionErrorMissing":
      "This proposal or class can no longer be found.",
    "lavie.actionErrorUnavailable":
      "The service is not responding right now. Try again later.",
    "lavie.actionErrorNetwork":
      "Could not connect. Check your network and try again.",
    "lavie.actionLockedExam":
      "{class} is in an exam: action proposals and follow-up suggestions are paused.",
    "lavie.actionLockedExamGeneric":
      "An exam is in progress: action proposals and follow-up suggestions are paused.",
    "lavie.shareActionOmitted":
      "(Class action proposals are not included in this shared copy)",
    "lavie.followUpLabel": "Follow-up suggestions",
    "lavie.followUpFilled": "The suggestion is in the message box.",
    "lavie.learningClose": "Close",
    "lavie.learningErrorVersion":
      "This changed somewhere else; the latest version has been loaded.",
    "lavie.learningErrorBlocked":
      "The safety filter blocked this content. Please rewrite it.",
    "lavie.learningErrorInvalid":
      "This is not valid. Check the length and characters.",
    "lavie.learningErrorForbidden":
      "You do not have permission to use this feature.",
    "lavie.learningErrorMissing":
      "This item no longer exists; the list has been reloaded.",
    "lavie.learningErrorUnavailable":
      "The service is not responding right now. Try again later.",
    "lavie.learningErrorNetwork":
      "Could not connect. Check your network and try again.",
    "lavie.subjectLabel": "Subject",
    "lavie.subjectFilter": "Filter by subject",
    "lavie.subjectAll": "All subjects",
    "lavie.subjectMath": "Math",
    "lavie.subjectPhysics": "Physics",
    "lavie.subjectChemistry": "Chemistry",
    "lavie.subjectBiology": "Biology",
    "lavie.subjectLiterature": "Literature",
    "lavie.subjectEnglish": "English",
    "lavie.subjectHistory": "History",
    "lavie.subjectGeography": "Geography",
    "lavie.subjectInformatics": "Computer science",
    "lavie.subjectGeneral": "General",
    "lavie.memoryButton": "Learning memory",
    "lavie.memoryOn": "On",
    "lavie.memoryOff": "Off",
    "lavie.memoryTitle": "Learning memory",
    "lavie.memoryPrivacy":
      "Off by default. When on, Lavie only remembers the study notes you allow, and you can turn it off or delete them at any time.",
    "lavie.memoryLoading": "Loading learning memory",
    "lavie.memoryErrorTitle": "Could not load memory",
    "lavie.memoryErrorDescription":
      "Something went wrong while loading your learning memory.",
    "lavie.memoryForbiddenTitle": "Memory is not available",
    "lavie.memorySwitch": "Allow Lavie to use learning memory",
    "lavie.memoryOnHint":
      "Lavie uses the notes that are on to personalise answers.",
    "lavie.memoryOffHint":
      "Lavie does not use any notes when answering. You can still prepare notes.",
    "lavie.memoryTurnedOn": "Learning memory turned on.",
    "lavie.memoryTurnedOff": "Learning memory turned off.",
    "lavie.memoryAddTitle": "Add a study note",
    "lavie.memoryContentLabel": "Note",
    "lavie.memoryContentPlaceholder":
      "For example: I often forget to flip the sign when moving terms.",
    "lavie.memoryAdd": "Add note",
    "lavie.memoryAdded": "Note added.",
    "lavie.memoryErrorLimit":
      "Memory already has 50 notes. Delete some before adding more.",
    "lavie.memoryListTitle": "Notes ({count}/50)",
    "lavie.memoryEmpty":
      "No notes yet. Add what you want Lavie to remember while you study.",
    "lavie.memoryEmptyFilter": "No notes for this subject.",
    "lavie.memoryItemSwitch": "Use {subject} note",
    "lavie.memoryItemOn": "Note turned on.",
    "lavie.memoryItemOff": "Note turned off.",
    "lavie.memoryEdit": "Edit note",
    "lavie.memorySave": "Save",
    "lavie.memorySaved": "Note saved.",
    "lavie.memoryDelete": "Delete note",
    "lavie.memoryDeleted": "Note deleted.",
    "lavie.memoryClearAll": "Clear all memory",
    "lavie.memoryClearConfirm":
      "Permanently delete {count} notes? This cannot be undone.",
    "lavie.memoryClearConfirmButton": "Delete all",
    "lavie.memoryCleared": "Deleted {count} notes.",
    "lavie.notebookButton": "Mistake notebook",
    "lavie.notebookDueBadge": "{count} due today",
    "lavie.notebookTitle": "Mistake notebook",
    "lavie.notebookDescription":
      "Only you can see it. Review at the right time to remember longer.",
    "lavie.notebookLoading": "Loading the mistake notebook",
    "lavie.notebookErrorTitle": "Could not load the notebook",
    "lavie.notebookErrorDescription":
      "Something went wrong while loading the mistake notebook.",
    "lavie.notebookForbiddenTitle": "The notebook is not available",
    "lavie.notebookTabsLabel": "Notebook views",
    "lavie.notebookTabDue": "Due today ({count})",
    "lavie.notebookTabAll": "All",
    "lavie.notebookTabArchived": "Archived",
    "lavie.notebookEmptyDueTitle": "Nothing to review today",
    "lavie.notebookEmptyDue": "You have reviewed everything due today.",
    "lavie.notebookEmptyAllTitle": "The notebook is empty",
    "lavie.notebookEmptyAll":
      "When the tutor spots a mistake or you save one yourself, it appears here.",
    "lavie.notebookEmptyArchivedTitle": "Nothing archived",
    "lavie.notebookEmptyArchived": "Entries you archive appear here.",
    "lavie.notebookEmptyFilter": "No entries for this subject.",
    "lavie.notebookMore": "Load more",
    "lavie.notebookDueToday": "Due today",
    "lavie.notebookNextReview": "Next review: {date}",
    "lavie.notebookArchivedNote": "Archived · no reminders",
    "lavie.masteryLabel": "Mastery {level}/3",
    "lavie.mistakeSavedStrip": "Saved to the mistake notebook: {topic}",
    "lavie.mistakeCapture": "Save to mistake notebook",
    "lavie.mistakeCaptureTitle": "Save to mistake notebook",
    "lavie.mistakeCaptureHint":
      "Check the draft, describe the mistake you made, then save. Only you can see the notebook.",
    "lavie.mistakeCaptureLoading": "Opening the notebook form",
    "lavie.mistakeCaptureSave": "Save to notebook",
    "lavie.mistakeTopic": "Topic",
    "lavie.mistakePrompt": "Problem",
    "lavie.mistakeSummary": "Mistake",
    "lavie.mistakeSummaryPlaceholder":
      "Where did it go wrong? For example: adding numerators and denominators directly.",
    "lavie.mistakeHint": "How to fix it",
    "lavie.mistakeHintReveal": "Show how to fix it",
    "lavie.mistakeFieldInvalid": "{field}: needs 1–{limit} characters.",
    "lavie.mistakeErrorDuplicate": "This answer is already in the notebook.",
    "lavie.mistakePractice": "Practise with the tutor",
    "lavie.mistakeArchive": "Archive",
    "lavie.mistakeArchived": "Entry archived.",
    "lavie.mistakeRestore": "Unarchive",
    "lavie.mistakeRestored": "Entry is back in the review list.",
    "lavie.mistakeDelete": "Delete",
    "lavie.mistakeDeleteConfirm": "Delete this entry permanently?",
    "lavie.mistakeDeleteYes": "Delete permanently",
    "lavie.mistakeDeleted": "Entry deleted from the notebook.",
    "lavie.reviewLabel": "Rate this review",
    "lavie.reviewAgain": "Again tomorrow",
    "lavie.reviewGood": "Remembered",
    "lavie.reviewMastered": "Mastered",
    "lavie.reviewDone": "Recorded “{outcome}”. Next review: {date}.",
    "lavie.practiceLockedExam":
      "{class} is in an exam: practising with the tutor is paused.",
    "lavie.practicePrompt":
      "I made a mistake on “{topic}”: {mistake} Please give me one similar exercise (without the solution) to practise.",
  },
} as const satisfies Record<Language, Record<string, string>>;

export type TranslationKey = keyof (typeof messages)["vi"];

type TranslationValues = Record<string, string | number>;

interface I18nContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, values?: TranslationValues) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function formatMessage(template: string, values?: TranslationValues) {
  if (!values) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name];
    return value === undefined ? match : String(value);
  });
}

/**
 * NAV-SIDEBAR-SAAS-04: the modifier key shown in shortcut hints ("Ctrl" or
 * "⌘" on Apple keyboards) and its `aria-keyshortcuts` name. Key names are
 * not translated.
 */
export function shortcutModifier(): {
  label: "⌘" | "Ctrl";
  aria: "Meta" | "Control";
} {
  if (typeof navigator === "undefined")
    return { label: "Ctrl", aria: "Control" };
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData?.platform ?? navigator.platform;
  return /mac|iphone|ipad|ipod/i.test(platform)
    ? { label: "⌘", aria: "Meta" }
    : { label: "Ctrl", aria: "Control" };
}

/**
 * UI-only device language flag (no user data or credentials). The default
 * ("vi") is never written, and switching back to "vi" removes the key.
 */
export const LANGUAGE_STORAGE_KEY = "tutorhub.language";

function readStoredLanguage(): Language {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === "en"
      ? "en"
      : "vi";
  } catch {
    return "vi";
  }
}

function writeStoredLanguage(next: Language) {
  try {
    if (next === "en") {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, "en");
    } else {
      window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    }
  } catch {
    // Storage can be unavailable in private mode or sandboxes.
  }
}

export function I18nProvider({
  children,
  initialLanguage,
}: PropsWithChildren<{ initialLanguage?: Language }>) {
  const [language, setLanguageState] = useState<Language>(
    () => initialLanguage ?? readStoredLanguage(),
  );

  const setLanguage = useCallback((next: Language) => {
    writeStoredLanguage(next);
    setLanguageState(next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      setLanguage,
      t: (key, values) => formatMessage(messages[language][key], values),
    }),
    [language, setLanguage],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error("useI18n must be used inside I18nProvider.");
  }

  return context;
}
