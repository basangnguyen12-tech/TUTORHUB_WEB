// Tệp SignInPage.tsx cài đặt giao diện Xác thực đa phương thức tại /sign-in:
//   - Đăng nhập bằng mật khẩu, mã OTP 6 số gửi qua email/điện thoại, Google, Microsoft, SSO tên miền trường học và sinh trắc học Passkey.
//   - Quy trình đăng ký tài khoản 3 bước có xác nhận điều khoản sử dụng và quy trình khôi phục mật khẩu an toàn.
//   - Tuân thủ nguyên tắc không lưu thông tin nhạy cảm vào Web Storage và giữ thông báo trung lập chống dò tài khoản.

import {
  APIRequestError,
  buildOAuthStartURL,
  completeEmailSignup,
  completePasswordRecovery,
  discoverAuthIdentifier,
  getPendingMFA,
  loginWithPassword,
  resendAuthChallenge,
  startEmailCodeLogin,
  startEmailSignup,
  startPasskeyAssertion,
  startPasswordRecovery,
  verifyEmailCodeLogin,
  verifyPasskeyAssertion,
  type APIRequestOptions,
  type AuthSignupChallengeResponse,
  type NativeAuthenticationResponse,
  type PasskeyAssertion,
  type PasskeyRequestOptions,
  type PasswordRecoveryResponse,
} from "@tutorhub/api-client";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@tutorhub/ui";
import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ChevronLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  School,
  User,
} from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { useI18n, type Language } from "../app/i18n";
import { DEFAULT_MFA_EXPIRES_IN_SECONDS, type MFAMethod } from "../app/mfa";
import {
  INVALID_PASSKEY_CODE,
  classifyCeremonyError,
  getPasskeyAssertion,
  isConditionalMediationAvailable,
  isWebAuthnSupported,
  signalUnknownPasskey,
} from "../app/passkeys";
import { phoneCountryOptions } from "../app/phone";
import { useSession } from "../app/session";
import { SignInLegalDialog } from "./SignInLegalDialog";
import { SignInMfaStep } from "./SignInMfaStep";
import { SignInPhoneForm } from "./SignInPhoneForm";
import {
  LINK_EMAIL_UNVERIFIED_TARGET,
  MIN_PASSWORD_LENGTH,
  getApiBaseUrl,
  linkPendingTarget,
  loginModeFor,
  passwordMinLengthFor,
  readCallbackError,
  readReturnTo,
  registrationPendingTarget,
  sanitizeReturnTo,
  searchWithoutCallbackError,
  signUpModeFor,
  socialAvailabilityFor,
  useAuthProviders,
  type CallbackErrorCode,
  type LoginMode,
  type SignUpMode,
  type SocialAvailability,
} from "./SignInPage.shared";
import { SignInSlider } from "./SignInSlider";
import type { SignInLegalTab } from "./signInLegalContent";
import "./SignInPage.css";

const LEGACY_REMEMBERED_EMAIL_KEY = "tutorhub.remembered_email";
const IDENTIFIER_MAX_LENGTH = 320;
const OTP_COOLDOWN_SECONDS = 60;
const MAX_RETRY_AFTER_SECONDS = 3600;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_PATTERN = /^\d{6}$/;

const AUTH_IMAGE_ROOT = "/images/auth";
const LOGO_SRC = `${AUTH_IMAGE_ROOT}/logomoi.png`;
const SLIDES = [
  { src: `${AUTH_IMAGE_ROOT}/slide_login/login1.png`, altKey: "slide1Alt" },
  { src: `${AUTH_IMAGE_ROOT}/slide_login/login2.png`, altKey: "slide2Alt" },
  { src: `${AUTH_IMAGE_ROOT}/slide_login/login3.png`, altKey: "slide3Alt" },
] as const;

const en = {
  titleLead: "",
  titleAccent: "Smart",
  titleTail: "Online Learning Platform",
  subtitle:
    "Join classes, connect with tutors, and track your schedule, all in one place.",
  sliderLabel: "TutorHub highlights",
  slidePosition: "{current} of {total}",
  slide1Alt:
    "Modern classroom with TutorHub screens showing the course library and a live whiteboard lesson",
  slide2Alt:
    "Online class with students on video sharing an interactive whiteboard on a large display and a tablet",
  slide3Alt:
    "TutorHub dashboard with today's classes, AI class matching, parent chat, and homework progress",
  slideFailed: "Slide image failed to load",
  previousSlide: "Previous slide",
  nextSlide: "Next slide",
  goToSlide: "Go to slide {index}",
  pauseSlides: "Pause slideshow",
  playSlides: "Play slideshow",
  panelLabel: "Account access",
  brandName: "TutorHub",
  signUp: "Sign Up",
  logIn: "Log In",
  loginHeading: "Log in to TutorHub",
  identifierLabel: "Email or username",
  identifierPlaceholder: "Enter email or username",
  passwordLabel: "Password",
  passwordPlaceholder: "Enter the password",
  keepSignedIn: "Keep me signed in",
  keepSignedInHint:
    "Session length is managed securely by the TutorHub identity portal.",
  keepSignedInNativeHint:
    "Stay signed in on this device for up to 30 days (administrator accounts: up to 24 hours). The server decides the final session length.",
  holdToShowPassword: "Press and hold to show password",
  or: "Or",
  facebook: "Continue with Facebook",
  google: "Sign in with Google",
  microsoft: "Sign in with Microsoft",
  forgotPassword: "Forgot password",
  signUpHeading: "Create an Account",
  fullNameLabel: "Full Name",
  emailLabel: "Email Address",
  getCode: "Get Code",
  resendCode: "Resend",
  codeCountdown: "{seconds}s",
  otpLabel: "OTP code",
  otpPlaceholder: "- Enter OTP Code -",
  signUpPasswordPlaceholder: "Password",
  termsLead: "I have read and agree to the ",
  userAgreement: "User Agreement",
  termsJoin: " and ",
  privacyPolicy: "Privacy Policy",
  createAccount: "Create Account",
  signUpEmailHeading: "Email",
  signUpEmailPlaceholder: "Please enter your email",
  signUpGetCode: "Get code",
  signUpRetryIn: "Try again in {seconds}s",
  signUpBackToEmail: "Back to email",
  signUpCodeHeading: "Verify your email",
  signUpCodeSentTo:
    "A 6-digit verification code has been sent to {email} if the address is eligible (valid for {minutes} min). Please enter it below.",
  signUpOtpLabel: "Please enter verification code",
  signUpOtpPlaceholder: "Enter 6-digit code",
  signUpResendIn: "Resend in {seconds}s",
  signUpContinue: "Continue",
  signUpBackToCode: "Back to verification code",
  signUpAccountHeading: "Set up your account",
  codeNotice:
    "Verification codes are issued by the TutorHub identity portal, so no code is sent from this page. Continue with secure sign-in to verify your email.",
  signUpNoticeTitle: "Finish on the TutorHub identity portal",
  signUpNotice:
    "TutorHub creates accounts through its central identity portal. Nothing you entered here was sent or saved.",
  continueSecure: "Continue to secure sign-in",
  recoverTitle: "Recover Password",
  recoverSubtitle: "Enter your registered email to receive an OTP code",
  recoverEmailPlaceholder: "e.g. admin@tutorhub.com",
  recoverOtpLabel: "Authentication Code (OTP)",
  recoverOtpPlaceholder: "123456",
  newPasswordLabel: "New Password",
  newPasswordPlaceholder: "Enter new password",
  resetPassword: "Reset Password",
  getBack: "Get back",
  recoverNoticeTitle: "Finish on the TutorHub identity portal",
  recoverNotice:
    "Passwords are reset through the TutorHub identity portal. Your new password was not sent or saved by this page.",
  errorFullName: "Please enter your full name.",
  errorEmail: "Please enter a valid email address.",
  errorOtp: "Please enter the 6-digit OTP code.",
  errorPassword: "Password must be at least {min} characters.",
  errorTerms: "You must agree to the User Agreement and Privacy Policy.",
  providersLoading: "Loading sign-in options…",
  providersError:
    "We couldn't load the sign-in options. Check your connection and try again.",
  retry: "Retry",
  loginUnavailable:
    "Sign-in is temporarily unavailable. Please try again later or contact your administrator.",
  signUpUnavailable:
    "New accounts can't be created right now. Please contact your administrator.",
  loggingIn: "Logging in…",
  creatingAccount: "Creating account…",
  sendingCode: "Sending…",
  submitWait: "{label} ({seconds}s)",
  errorIdentifier: "Please enter your email.",
  errorPasswordRequired: "Please enter your password.",
  loginInvalid: "Incorrect email or password.",
  loginMfaRequired:
    "This account requires two-step verification, but no verification method is available. Please try again or contact your administrator.",
  mfaExpired: "Your verification session expired. Please sign in again.",
  mfaRecoveryExpired:
    "The verification session expired. Request a new email code to reset your password.",
  mfaLoading: "Loading two-step verification…",
  mfaLoadError:
    "Two-step verification could not be loaded. Try again, or go back and sign in again.",
  mfaBack: "Back to sign in",
  rateLimited: "Too many attempts. Please wait a moment and try again.",
  rateLimitedWait: "Too many attempts. Please try again in {seconds} seconds.",
  busy: "TutorHub is busy right now. Please try again shortly.",
  busyWait:
    "TutorHub is busy right now. Please try again in {seconds} seconds.",
  networkError: "Couldn't reach TutorHub. Check your connection and try again.",
  genericError: "Something went wrong. Please try again.",
  sessionError: "You're signed in, but we couldn't load your account yet.",
  codeSent:
    "If the email address is valid and eligible, a 6-digit verification code has been sent. Please check your inbox. The code is valid for {minutes} minutes.",
  codeExpired:
    "Your verification code has expired. Select Resend to get a new code.",
  errorCodeRequired: "Select Get Code to receive a verification code first.",
  errorCodeExpired: "This code has expired. Select Resend to get a new code.",
  errorPasswordPolicy:
    "This password is too weak or appears on a list of common or leaked passwords. Please choose a stronger password.",
  errorTermsChanged:
    "The User Agreement or Privacy Policy has just been updated. Please review it and agree again.",
  reviewTerms: "Review updated terms",
  signUpFailed:
    "We couldn't complete sign-up. Check the code or request a new one, then try again. If you already have an account, try logging in.",
  useOtp: "Log in with OTP",
  usePassword: "Log in with password",
  otpChannelLabel: "Receive the OTP by",
  otpChannelEmail: "Email",
  otpChannelPhone: "Phone",
  emailCodeHeading: "Log in with a code sent to your email",
  codeInvalid:
    "The code is incorrect or has expired. Check it or select Resend to get a new code.",
  resettingPassword: "Resetting password…",
  recoverSubtitleNative:
    "Enter your email to receive a 6-digit code, then choose a new password.",
  passwordResetDone:
    "Your password has been reset and all your sessions were signed out. Please log in again with your new password.",
  socialLegalLead: "By signing in, you agree to the ",
  socialLegalTail: " of TutorHub.",
  callbackSignupDisabled:
    "New accounts can't be created with this sign-in option right now. Log in with the method you used before or contact your administrator.",
  callbackEmailUnverified:
    "The email address of the account you chose isn't verified by its provider. Verify it there, then try again, or use another sign-in method.",
  callbackProviderUnavailable:
    "This sign-in option isn't available right now. Please use another sign-in method.",
  callbackAssuranceRequired:
    "This account requires a stronger sign-in method. Log in with the security method set up for it.",
  callbackAuthenticationFailed:
    "We couldn't complete that sign-in. Please try again.",
  callbackTemporarilyUnavailable:
    "Sign-in is temporarily interrupted. Please try again in a few minutes.",
  callbackRateLimited:
    "Too many sign-in attempts. Please wait a moment and try again.",
  callbackUnknown: "We couldn't complete that sign-in. Please try again.",
  passkeySignIn: "Sign in with a passkey",
  passkeyWaiting: "Waiting for your passkey…",
  passkeyCancelled: "Passkey sign-in was cancelled.",
  passkeyInvalid:
    "We couldn't verify this passkey. It may have been removed from your account. Try another passkey or sign-in method.",
  passkeyClone:
    "This passkey can't be accepted. Sign in another way and review your passkeys in Settings.",
  passkeyUnsupported:
    "This browser can't use passkeys. Please use another sign-in method.",
  passkeyUnavailable:
    "Passkey sign-in isn't available right now. Please use another sign-in method.",
  passkeyFailed: "The passkey couldn't be used. Please try again.",
  schoolSSOButton: "Sign in with school SSO",
  schoolSSOChecking: "Checking your school's sign-in…",
  schoolSSOEmailRequired:
    "Enter your school email address to continue with school SSO.",
  schoolSSORequired:
    "{domain} requires signing in with your school's {provider} account.",
  schoolSSOOptional:
    "Your school ({domain}) supports signing in with its {provider} account. You can also continue with your password or an email code.",
  schoolSSOContinue: "Continue with school {provider}",
  schoolSSORedirecting: "Opening your school's sign-in…",
  schoolSSONone:
    "School SSO isn't set up for this email domain. Continue with another sign-in method.",
  ssoRequired:
    "This email address must sign in through your school's SSO. Use “Sign in with school SSO” with your school account.",
  callbackSsoRequired:
    "You can't sign in with that account: this email domain requires your school's SSO. Choose the Google or Microsoft account your school issued, or use “Sign in with school SSO”.",
  ssoRequiredAccount:
    "This account belongs to a school that requires school SSO. Enter your school email, then choose “Sign in with school SSO”.",
  ssoRequiredSignInPage:
    "This account must sign in through your school's SSO. Go back to the sign-in page, enter your school email and choose “Sign in with school SSO”.",
  ssoBackToSignIn: "Back to sign-in for school SSO",
};

type SignInCopy = Record<keyof typeof en, string>;
type CopyKey = keyof SignInCopy;

const vi: SignInCopy = {
  titleLead: "Nền tảng học online",
  titleAccent: "thông minh",
  titleTail: "",
  subtitle:
    "Tham gia lớp học, kết nối gia sư và theo dõi lịch học, tất cả ở cùng một nơi.",
  sliderLabel: "Điểm nổi bật của TutorHub",
  slidePosition: "{current}/{total}",
  slide1Alt:
    "Lớp học hiện đại với màn hình TutorHub hiển thị thư viện khóa học và bảng trắng đang giảng bài",
  slide2Alt:
    "Lớp học trực tuyến với học sinh qua video cùng dùng bảng trắng tương tác trên màn hình lớn và máy tính bảng",
  slide3Alt:
    "Bảng điều khiển TutorHub với lớp học hôm nay, gợi ý lớp bằng AI, trò chuyện với phụ huynh và tiến độ bài tập",
  slideFailed: "Chưa tải được ảnh trình chiếu",
  previousSlide: "Ảnh trước",
  nextSlide: "Ảnh tiếp theo",
  goToSlide: "Chuyển tới ảnh {index}",
  pauseSlides: "Tạm dừng trình chiếu",
  playSlides: "Tiếp tục trình chiếu",
  panelLabel: "Truy cập tài khoản",
  brandName: "TutorHub",
  signUp: "Đăng ký",
  logIn: "Đăng nhập",
  loginHeading: "Đăng nhập vào TutorHub",
  identifierLabel: "Email hoặc tên đăng nhập",
  identifierPlaceholder: "Nhập email hoặc tên đăng nhập",
  passwordLabel: "Mật khẩu",
  passwordPlaceholder: "Nhập mật khẩu",
  keepSignedIn: "Duy trì đăng nhập",
  keepSignedInHint:
    "Thời hạn phiên đăng nhập do cổng định danh TutorHub quản lý an toàn.",
  keepSignedInNativeHint:
    "Duy trì đăng nhập trên thiết bị này tối đa 30 ngày (tài khoản quản trị: tối đa 24 giờ). Thời hạn phiên thực tế do máy chủ quyết định.",
  holdToShowPassword: "Nhấn giữ để hiện mật khẩu",
  or: "Hoặc",
  facebook: "Tiếp tục với Facebook",
  google: "Đăng nhập bằng Google",
  microsoft: "Đăng nhập bằng Microsoft",
  forgotPassword: "Quên mật khẩu",
  signUpHeading: "Tạo tài khoản mới",
  fullNameLabel: "Họ và tên",
  emailLabel: "Địa chỉ email",
  getCode: "Lấy mã",
  resendCode: "Gửi lại",
  codeCountdown: "{seconds}s",
  otpLabel: "Mã OTP",
  otpPlaceholder: "- Nhập mã OTP -",
  signUpPasswordPlaceholder: "Mật khẩu",
  termsLead: "Tôi đã đọc và đồng ý với ",
  userAgreement: "Thỏa thuận người dùng",
  termsJoin: " và ",
  privacyPolicy: "Chính sách quyền riêng tư",
  createAccount: "Tạo tài khoản",
  signUpEmailHeading: "Email",
  signUpEmailPlaceholder: "Vui lòng nhập email của bạn",
  signUpGetCode: "Lấy mã",
  signUpRetryIn: "Thử lại sau {seconds}s",
  signUpBackToEmail: "Quay lại nhập email",
  signUpCodeHeading: "Xác minh email",
  signUpCodeSentTo:
    "Mã xác minh 6 chữ số đã được gửi đến {email} (nếu địa chỉ hợp lệ, hiệu lực {minutes} phút). Vui lòng nhập mã xác minh vào bên dưới.",
  signUpOtpLabel: "Vui lòng nhập mã xác minh",
  signUpOtpPlaceholder: "Nhập mã 6 chữ số",
  signUpResendIn: "Gửi lại sau {seconds}s",
  signUpContinue: "Tiếp tục",
  signUpBackToCode: "Quay lại nhập mã xác minh",
  signUpAccountHeading: "Thiết lập tài khoản",
  codeNotice:
    "Mã xác minh do cổng định danh TutorHub cấp nên trang này không gửi mã. Hãy tiếp tục đăng nhập bảo mật để xác minh email.",
  signUpNoticeTitle: "Hoàn tất tại cổng định danh TutorHub",
  signUpNotice:
    "TutorHub tạo tài khoản qua cổng định danh tập trung. Thông tin bạn vừa nhập chưa được gửi hay lưu lại.",
  continueSecure: "Tiếp tục đăng nhập bảo mật",
  recoverTitle: "Khôi phục mật khẩu",
  recoverSubtitle: "Nhập email đã đăng ký để nhận mã OTP",
  recoverEmailPlaceholder: "ví dụ: admin@tutorhub.com",
  recoverOtpLabel: "Mã xác thực (OTP)",
  recoverOtpPlaceholder: "123456",
  newPasswordLabel: "Mật khẩu mới",
  newPasswordPlaceholder: "Nhập mật khẩu mới",
  resetPassword: "Đặt lại mật khẩu",
  getBack: "Quay lại",
  recoverNoticeTitle: "Hoàn tất tại cổng định danh TutorHub",
  recoverNotice:
    "Mật khẩu được đặt lại qua cổng định danh TutorHub. Mật khẩu mới chưa được gửi hay lưu bởi trang này.",
  errorFullName: "Vui lòng nhập họ và tên.",
  errorEmail: "Vui lòng nhập địa chỉ email hợp lệ.",
  errorOtp: "Vui lòng nhập mã OTP gồm 6 chữ số.",
  errorPassword: "Mật khẩu cần có ít nhất {min} ký tự.",
  errorTerms:
    "Bạn cần đồng ý với Thỏa thuận người dùng và Chính sách quyền riêng tư.",
  providersLoading: "Đang tải phương thức đăng nhập…",
  providersError:
    "Chưa tải được các phương thức đăng nhập. Vui lòng kiểm tra kết nối và thử lại.",
  retry: "Thử lại",
  loginUnavailable:
    "Tính năng đăng nhập tạm thời chưa khả dụng. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
  signUpUnavailable:
    "Hiện chưa thể tạo tài khoản mới. Vui lòng liên hệ quản trị viên.",
  loggingIn: "Đang đăng nhập…",
  creatingAccount: "Đang tạo tài khoản…",
  sendingCode: "Đang gửi…",
  submitWait: "{label} ({seconds}s)",
  errorIdentifier: "Vui lòng nhập email.",
  errorPasswordRequired: "Vui lòng nhập mật khẩu.",
  loginInvalid: "Email hoặc mật khẩu không đúng.",
  loginMfaRequired:
    "Tài khoản này yêu cầu xác minh hai bước nhưng hiện không có phương thức xác minh khả dụng. Vui lòng thử lại hoặc liên hệ quản trị viên.",
  mfaExpired: "Phiên xác minh đã hết hạn. Vui lòng đăng nhập lại.",
  mfaRecoveryExpired:
    "Phiên xác minh đã hết hạn. Hãy yêu cầu mã email mới để đặt lại mật khẩu.",
  mfaLoading: "Đang tải bước xác minh hai bước…",
  mfaLoadError:
    "Chưa thể tải bước xác minh hai bước. Hãy thử lại hoặc quay lại đăng nhập.",
  mfaBack: "Quay lại đăng nhập",
  rateLimited: "Bạn đã thử quá nhiều lần. Vui lòng chờ một lát rồi thử lại.",
  rateLimitedWait:
    "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau {seconds} giây.",
  busy: "Hệ thống đang bận. Vui lòng thử lại sau giây lát.",
  busyWait: "Hệ thống đang bận. Vui lòng thử lại sau {seconds} giây.",
  networkError:
    "Không kết nối được tới TutorHub. Vui lòng kiểm tra kết nối mạng và thử lại.",
  genericError: "Đã có lỗi xảy ra. Vui lòng thử lại.",
  sessionError: "Bạn đã đăng nhập nhưng chưa tải được thông tin tài khoản.",
  codeSent:
    "Nếu email hợp lệ và đủ điều kiện, mã xác thực 6 chữ số đã được gửi. Vui lòng kiểm tra hộp thư. Mã có hiệu lực trong {minutes} phút.",
  codeExpired: "Mã xác thực đã hết hạn. Vui lòng bấm Gửi lại để nhận mã mới.",
  errorCodeRequired: "Vui lòng bấm Lấy mã để nhận mã xác thực trước.",
  errorCodeExpired: "Mã đã hết hạn. Vui lòng bấm Gửi lại để nhận mã mới.",
  errorPasswordPolicy:
    "Mật khẩu chưa đạt chuẩn an toàn hoặc nằm trong danh sách mật khẩu phổ biến/bị lộ. Vui lòng chọn mật khẩu mạnh hơn.",
  errorTermsChanged:
    "Thỏa thuận người dùng hoặc Chính sách quyền riêng tư vừa được cập nhật. Vui lòng xem lại và đồng ý lại.",
  reviewTerms: "Xem điều khoản mới",
  signUpFailed:
    "Không thể hoàn tất đăng ký. Vui lòng kiểm tra lại mã hoặc yêu cầu mã mới rồi thử lại. Nếu bạn đã có tài khoản, hãy thử đăng nhập.",
  useOtp: "Đăng nhập với OTP",
  usePassword: "Đăng nhập bằng mật khẩu",
  otpChannelLabel: "Nhận mã OTP qua",
  otpChannelEmail: "Email",
  otpChannelPhone: "Số điện thoại",
  emailCodeHeading: "Đăng nhập bằng mã gửi tới email",
  codeInvalid:
    "Mã không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc bấm Gửi lại để nhận mã mới.",
  resettingPassword: "Đang đặt lại mật khẩu…",
  recoverSubtitleNative:
    "Nhập email để nhận mã 6 chữ số, sau đó chọn mật khẩu mới.",
  passwordResetDone:
    "Mật khẩu đã được đặt lại và mọi phiên đăng nhập của bạn đã bị đăng xuất. Vui lòng đăng nhập lại bằng mật khẩu mới.",
  socialLegalLead: "Bằng việc đăng nhập, bạn đồng ý với ",
  socialLegalTail: " của TutorHub.",
  callbackSignupDisabled:
    "Hiện chưa thể tạo tài khoản mới bằng phương thức này. Hãy đăng nhập bằng phương thức bạn đã dùng trước đây hoặc liên hệ quản trị viên.",
  callbackEmailUnverified:
    "Email của tài khoản bạn chọn chưa được nhà cung cấp xác minh. Hãy xác minh email rồi thử lại, hoặc dùng phương thức đăng nhập khác.",
  callbackProviderUnavailable:
    "Phương thức đăng nhập này hiện không khả dụng. Vui lòng dùng phương thức khác.",
  callbackAssuranceRequired:
    "Tài khoản này yêu cầu phương thức xác thực mạnh hơn. Hãy đăng nhập bằng phương thức bảo mật đã thiết lập.",
  callbackAuthenticationFailed:
    "Không thể hoàn tất đăng nhập. Vui lòng thử lại.",
  callbackTemporarilyUnavailable:
    "Đăng nhập đang tạm gián đoạn. Vui lòng thử lại sau ít phút.",
  callbackRateLimited:
    "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ một lát rồi thử lại.",
  callbackUnknown: "Không thể hoàn tất đăng nhập. Vui lòng thử lại.",
  passkeySignIn: "Đăng nhập bằng Passkey",
  passkeyWaiting: "Đang chờ passkey…",
  passkeyCancelled: "Đã hủy xác thực passkey.",
  passkeyInvalid:
    "Không thể xác minh passkey này. Có thể passkey đã bị gỡ khỏi tài khoản. Hãy thử passkey khác hoặc cách đăng nhập khác.",
  passkeyClone:
    "Passkey này không được chấp nhận. Hãy đăng nhập bằng cách khác và kiểm tra danh sách passkey trong Cài đặt.",
  passkeyUnsupported:
    "Trình duyệt này không dùng được passkey. Vui lòng chọn cách đăng nhập khác.",
  passkeyUnavailable:
    "Đăng nhập bằng passkey hiện không khả dụng. Vui lòng chọn cách đăng nhập khác.",
  passkeyFailed: "Không thể dùng passkey. Vui lòng thử lại.",
  schoolSSOButton: "Đăng nhập bằng SSO trường học",
  schoolSSOChecking: "Đang kiểm tra cổng đăng nhập của trường…",
  schoolSSOEmailRequired:
    "Nhập email trường học của bạn để tiếp tục với SSO trường học.",
  schoolSSORequired:
    "Tên miền {domain} yêu cầu đăng nhập bằng tài khoản {provider} của trường.",
  schoolSSOOptional:
    "Trường của bạn ({domain}) hỗ trợ đăng nhập bằng tài khoản {provider} của trường. Bạn vẫn có thể tiếp tục bằng mật khẩu hoặc mã email.",
  schoolSSOContinue: "Tiếp tục với {provider} của trường",
  schoolSSORedirecting: "Đang mở cổng đăng nhập của trường…",
  schoolSSONone:
    "Tên miền email này chưa bật SSO trường học. Hãy tiếp tục bằng phương thức đăng nhập khác.",
  ssoRequired:
    "Email này phải đăng nhập qua SSO của trường. Hãy dùng “Đăng nhập bằng SSO trường học” với tài khoản trường cấp.",
  callbackSsoRequired:
    "Không thể đăng nhập bằng tài khoản đó: tên miền email này yêu cầu đăng nhập qua SSO của trường. Hãy chọn đúng tài khoản Google hoặc Microsoft do trường cấp, hoặc dùng “Đăng nhập bằng SSO trường học”.",
  ssoRequiredAccount:
    "Tài khoản này thuộc trường học bắt buộc đăng nhập qua SSO trường học. Hãy nhập email trường của bạn rồi chọn “Đăng nhập bằng SSO trường học”.",
  ssoRequiredSignInPage:
    "Tài khoản này phải đăng nhập qua SSO của trường. Hãy quay lại trang đăng nhập, nhập email trường của bạn rồi chọn “Đăng nhập bằng SSO trường học”.",
  ssoBackToSignIn: "Quay lại đăng nhập bằng SSO trường học",
};

const copyByLanguage: Record<Language, SignInCopy> = { en, vi };

function useSignInCopy() {
  const { language } = useI18n();
  return copyByLanguage[language];
}

function formatCopy(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name];
    return value === undefined ? match : String(value);
  });
}

const CALLBACK_ERROR_COPY: Record<CallbackErrorCode | "unknown", CopyKey> = {
  assurance_required: "callbackAssuranceRequired",
  auth_sso_required: "callbackSsoRequired",
  authentication_failed: "callbackAuthenticationFailed",
  email_unverified: "callbackEmailUnverified",
  provider_unavailable: "callbackProviderUnavailable",
  rate_limited: "callbackRateLimited",
  signup_disabled: "callbackSignupDisabled",
  temporarily_unavailable: "callbackTemporarilyUnavailable",
  unknown: "callbackUnknown",
};

// GoogleMark vẽ biểu trưng chuẩn của nút Đăng nhập bằng Google.
function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      className="sign-in-google-mark"
      focusable="false"
      height={20}
      viewBox="0 0 48 48"
      width={20}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        fill="#EA4335"
      />
      <path
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        fill="#4285F4"
      />
      <path
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        fill="#FBBC05"
      />
      <path
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        fill="#34A853"
      />
      <path d="M0 0h48v48H0z" fill="none" />
    </svg>
  );
}

// FacebookMark vẽ biểu trưng chuẩn của nút Đăng nhập bằng Facebook.
function FacebookMark() {
  return (
    <svg
      aria-hidden="true"
      className="sign-in-facebook-mark"
      focusable="false"
      height={20}
      viewBox="0 0 1024 1024"
      width={20}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M1024 512C1024 229.23 794.77 0 512 0S0 229.23 0 512c0 255.55 187.23 467.37 432 505.78V660H302V512h130V399.2C432 270.88 508.44 200 625.39 200 681.41 200 740 210 740 210v126h-64.56c-63.6 0-83.44 39.47-83.44 79.96V512h142l-22.7 148H592v357.78C836.77 979.37 1024 767.55 1024 512z"
        fill="#1877F2"
      />
      <path
        d="M711.3 660 734 512H592v-96.04c0-40.49 19.84-79.96 83.44-79.96H740V210s-58.59-10-114.61-10C508.44 200 432 270.88 432 399.2V512H302v148h130v357.78a517.58 517.58 0 0 0 160 0V660z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

// MicrosoftMark vẽ biểu trưng chuẩn của nút Đăng nhập bằng Microsoft.
function MicrosoftMark() {
  return (
    <svg
      aria-hidden="true"
      className="sign-in-microsoft-mark"
      focusable="false"
      height={20}
      viewBox="0 0 21 21"
      width={20}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect fill="#F25022" height={9} width={9} x={1} y={1} />
      <rect fill="#7FBA00" height={9} width={9} x={11} y={1} />
      <rect fill="#00A4EF" height={9} width={9} x={1} y={11} />
      <rect fill="#FFB900" height={9} width={9} x={11} y={11} />
    </svg>
  );
}

type AuthFailure =
  | { kind: "invalidCredentials" }
  | { kind: "mfaRequired" }
  | { kind: "mfaExpired" }
  | { kind: "mfaRecoveryExpired" }
  | { kind: "rateLimited"; retryAfterSeconds?: number }
  | { kind: "busy"; retryAfterSeconds?: number }
  | { kind: "badRequest" }
  | { kind: "termsChanged" }
  | { kind: "passwordPolicy" }
  | { kind: "signUpFailed" }
  | { kind: "codeInvalid" }
  | { kind: "session" }
  | { kind: "network" }
  | { kind: "passkeyInvalid" }
  | { kind: "passkeyClone" }
  | { kind: "passkeyUnsupported" }
  | { kind: "passkeyUnavailable" }
  | { kind: "passkeyFailed" }
  | { kind: "ssoRequired" }
  | { kind: "ssoRequiredAccount" }
  | { kind: "generic" };

const SSO_REQUIRED_CODE = "auth_sso_required";

function isSsoRequired(failure: AuthFailure | null) {
  return (
    failure?.kind === "ssoRequired" || failure?.kind === "ssoRequiredAccount"
  );
}

function boundedRetryAfter(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.min(Math.ceil(value), MAX_RETRY_AFTER_SECONDS)
    : undefined;
}

// authFailureFrom chuẩn hóa lỗi mạng và mã lỗi RFC 9457 từ máy chủ sang trạng thái thông báo trên biểu mẫu.
function authFailureFrom(error: unknown): AuthFailure {
  if (!(error instanceof APIRequestError)) {
    return { kind: "network" };
  }
  switch (error.status) {
    case 400:
      if (error.problem?.code === "auth_terms_version_changed") {
        return { kind: "termsChanged" };
      }
      if (error.problem?.code === "auth_password_policy") {
        return { kind: "passwordPolicy" };
      }
      return { kind: "badRequest" };
    case 401:
      return { kind: "invalidCredentials" };
    case 403:
      return error.problem?.code === SSO_REQUIRED_CODE
        ? { kind: "ssoRequired" }
        : { kind: "generic" };
    case 429:
      return {
        kind: "rateLimited",
        retryAfterSeconds: boundedRetryAfter(error.retryAfterSeconds),
      };
    case 503:
      return {
        kind: "busy",
        retryAfterSeconds: boundedRetryAfter(error.retryAfterSeconds),
      };
    default:
      return { kind: "generic" };
  }
}

// passkeyFailureFrom phân loại kết quả lỗi hoặc hủy thao tác từ hộp thoại khóa sinh trắc học WebAuthn của trình duyệt.
function passkeyFailureFrom(error: unknown): AuthFailure {
  if (!(error instanceof APIRequestError)) return { kind: "network" };
  switch (error.status) {
    case 401:
      return error.problem?.code === INVALID_PASSKEY_CODE
        ? { kind: "passkeyInvalid" }
        : { kind: "passkeyFailed" };
    case 403:
      if (error.problem?.code === SSO_REQUIRED_CODE) {
        return { kind: "ssoRequiredAccount" };
      }
      return error.problem?.code === "auth_passkey_clone_detected"
        ? { kind: "passkeyClone" }
        : { kind: "passkeyFailed" };
    case 404:
      return { kind: "passkeyUnavailable" };
    case 429:
    case 503:
      return authFailureFrom(error);
    default:
      return { kind: "passkeyFailed" };
  }
}

function retryAfterOf(failure: AuthFailure) {
  return failure.kind === "rateLimited" || failure.kind === "busy"
    ? failure.retryAfterSeconds
    : undefined;
}

function failureText(c: SignInCopy, failure: AuthFailure) {
  switch (failure.kind) {
    case "invalidCredentials":
      return c.loginInvalid;
    case "mfaRequired":
      return c.loginMfaRequired;
    case "mfaExpired":
      return c.mfaExpired;
    case "mfaRecoveryExpired":
      return c.mfaRecoveryExpired;
    case "rateLimited":
      return failure.retryAfterSeconds
        ? formatCopy(c.rateLimitedWait, {
            seconds: failure.retryAfterSeconds,
          })
        : c.rateLimited;
    case "busy":
      return failure.retryAfterSeconds
        ? formatCopy(c.busyWait, { seconds: failure.retryAfterSeconds })
        : c.busy;
    case "signUpFailed":
      return c.signUpFailed;
    case "codeInvalid":
      return c.codeInvalid;
    case "session":
      return c.sessionError;
    case "network":
      return c.networkError;
    case "passkeyInvalid":
      return c.passkeyInvalid;
    case "passkeyClone":
      return c.passkeyClone;
    case "passkeyUnsupported":
      return c.passkeyUnsupported;
    case "passkeyUnavailable":
      return c.passkeyUnavailable;
    case "passkeyFailed":
      return c.passkeyFailed;
    case "ssoRequired":
      return c.ssoRequired;
    case "ssoRequiredAccount":
      return c.ssoRequiredAccount;
    default:
      return c.genericError;
  }
}

function clearLegacyRememberedEmail() {
  try {
    window.localStorage.removeItem(LEGACY_REMEMBERED_EMAIL_KEY);
  } catch {
    // Bỏ qua khi không truy cập được localStorage.
  }
}

function useCountdown() {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (remaining <= 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  const start = useCallback((seconds: number) => {
    setRemaining(
      Number.isFinite(seconds) && seconds > 0
        ? Math.min(Math.ceil(seconds), MAX_RETRY_AFTER_SECONDS)
        : 0,
    );
  }, []);
  const reset = useCallback(() => setRemaining(0), []);

  return { remaining, reset, start };
}

function usePasswordReveal() {
  const [visible, setVisible] = useState(false);
  const conceal = useCallback(() => setVisible(false), []);
  useEffect(() => {
    if (!visible) {
      return;
    }
    window.addEventListener("blur", conceal);
    return () => window.removeEventListener("blur", conceal);
  }, [conceal, visible]);
  return { conceal, setVisible, visible };
}

interface PasswordRevealButtonProps {
  controls: string;
  onConceal: () => void;
  onReveal: () => void;
  visible: boolean;
}

// PasswordRevealButton hiển thị nút con mắt nhấn-giữ để xem tạm mật khẩu và tự che lại ngay khi nhả chuột hoặc rời ô.
function PasswordRevealButton({
  controls,
  onConceal,
  onReveal,
  visible,
}: PasswordRevealButtonProps) {
  const c = useSignInCopy();
  return (
    <button
      aria-controls={controls}
      aria-label={c.holdToShowPassword}
      aria-pressed={visible}
      className="sign-in-input-group__toggle"
      onBlur={onConceal}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          onReveal();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") {
          onConceal();
        }
      }}
      onLostPointerCapture={onConceal}
      onMouseDown={(event) => event.preventDefault()}
      onPointerCancel={onConceal}
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return;
        }
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Bỏ qua nếu thiết bị con trỏ không hỗ trợ setPointerCapture.
        }
        onReveal();
      }}
      onPointerUp={onConceal}
      title={c.holdToShowPassword}
      type="button"
    >
      {visible ? (
        <Eye aria-hidden="true" focusable="false" size={18} />
      ) : (
        <EyeOff aria-hidden="true" focusable="false" size={18} />
      )}
    </button>
  );
}

const CONDITIONAL_ABORT_GRACE_MS = 1000;

interface BackgroundPasskeyRequest {
  controller: AbortController;
  settled: Promise<void>;
}

interface PasskeySignInOptions {
  conditional: boolean;
  enabled: boolean;
  keepSignedIn: boolean;
  onAuthenticated: () => Promise<void>;
  onMfaRequired: (methods: readonly MFAMethod[]) => void;
  onSsoRequired?: () => void;
}

type PasskeyVerifyOutcome =
  | { kind: "authenticated" }
  | { kind: "mfa"; methods: readonly MFAMethod[] }
  | { kind: "failed"; failure: AuthFailure };

// usePasskeySignIn điều phối đăng nhập bằng Passkey (cả gợi ý tự điền nền lẫn bấm nút mở khóa sinh trắc học).
function usePasskeySignIn({
  conditional,
  enabled,
  keepSignedIn,
  onAuthenticated,
  onMfaRequired,
  onSsoRequired,
}: PasskeySignInOptions) {
  const [pending, setPending] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [rearm, setRearm] = useState(0);
  const [autofillHeld, setAutofillHeld] = useState(false);
  const lock = useCountdown();
  const lockStart = lock.start;
  const keepSignedInRef = useRef(keepSignedIn);
  const onAuthenticatedRef = useRef(onAuthenticated);
  const onMfaRequiredRef = useRef(onMfaRequired);
  const onSsoRequiredRef = useRef(onSsoRequired);
  const backgroundRef = useRef<BackgroundPasskeyRequest | null>(null);
  const runningRef = useRef(false);

  useEffect(() => {
    keepSignedInRef.current = keepSignedIn;
    onAuthenticatedRef.current = onAuthenticated;
    onMfaRequiredRef.current = onMfaRequired;
    onSsoRequiredRef.current = onSsoRequired;
  });

  const fail = useCallback(
    (next: AuthFailure) => {
      const retryAfter = retryAfterOf(next);
      if (retryAfter) lockStart(retryAfter);
      setFailure(next);
      setPending(false);
      if (isSsoRequired(next)) {
        setAutofillHeld(true);
        onSsoRequiredRef.current?.();
      }
    },
    [lockStart],
  );

  const verify = useCallback(
    async (
      options: PasskeyRequestOptions,
      assertion: PasskeyAssertion,
    ): Promise<PasskeyVerifyOutcome> => {
      try {
        const result = await verifyPasskeyAssertion(
          { assertion, keep_signed_in: keepSignedInRef.current },
          { baseUrl: getApiBaseUrl() },
        );
        return result.status === "mfa_required"
          ? { kind: "mfa", methods: result.methods }
          : { kind: "authenticated" };
      } catch (error) {
        void signalUnknownPasskey(error, {
          credentialId: assertion.id,
          rpId: options.rpId,
        });
        return { kind: "failed", failure: passkeyFailureFrom(error) };
      }
    },
    [],
  );

  const requireMfa = useCallback((methods: readonly MFAMethod[]) => {
    setPending(false);
    onMfaRequiredRef.current(methods);
  }, []);

  const finish = useCallback(async () => {
    setFailure(null);
    setPending(true);
    try {
      await onAuthenticatedRef.current();
    } catch {
      setFailure({ kind: "session" });
    } finally {
      setPending(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled || !conditional || autofillHeld) return;
    const controller = new AbortController();
    const request: BackgroundPasskeyRequest = {
      controller,
      settled: Promise.resolve(),
    };
    request.settled = (async () => {
      if (!(await isConditionalMediationAvailable())) return;
      if (controller.signal.aborted) return;
      let options: PasskeyRequestOptions;
      let assertion: PasskeyAssertion;
      try {
        options = await startPasskeyAssertion({
          baseUrl: getApiBaseUrl(),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        assertion = await getPasskeyAssertion(options, {
          mediation: "conditional",
          signal: controller.signal,
        });
      } catch {
        return;
      }
      if (controller.signal.aborted || runningRef.current) return;
      runningRef.current = true;
      setCancelled(false);
      setFailure(null);
      setPending(true);
      try {
        const outcome = await verify(options, assertion);
        if (outcome.kind === "failed") {
          fail(outcome.failure);
          return;
        }
        if (outcome.kind === "mfa") {
          requireMfa(outcome.methods);
          return;
        }
        await finish();
      } finally {
        runningRef.current = false;
      }
    })();
    backgroundRef.current = request;
    return () => {
      controller.abort();
      if (backgroundRef.current === request) backgroundRef.current = null;
    };
  }, [
    autofillHeld,
    conditional,
    enabled,
    fail,
    finish,
    rearm,
    requireMfa,
    verify,
  ]);

  const stopBackground = useCallback(async () => {
    const background = backgroundRef.current;
    if (!background) return;
    background.controller.abort();
    await Promise.race([
      background.settled,
      new Promise((resolve) =>
        window.setTimeout(resolve, CONDITIONAL_ABORT_GRACE_MS),
      ),
    ]);
  }, []);

  const signIn = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setCancelled(false);
    setFailure(null);
    setPending(true);
    try {
      const background = backgroundRef.current;
      if (background) {
        background.controller.abort();
        await Promise.race([
          background.settled,
          new Promise((resolve) =>
            window.setTimeout(resolve, CONDITIONAL_ABORT_GRACE_MS),
          ),
        ]);
      }
      let options: PasskeyRequestOptions;
      try {
        options = await startPasskeyAssertion({ baseUrl: getApiBaseUrl() });
      } catch (error) {
        fail(passkeyFailureFrom(error));
        return;
      }
      let assertion: PasskeyAssertion;
      try {
        assertion = await getPasskeyAssertion(options, {
          mediation: "optional",
        });
      } catch (error) {
        const kind = classifyCeremonyError(error);
        if (kind === "cancelled") {
          setPending(false);
          setCancelled(true);
          setRearm((value) => value + 1);
          return;
        }
        fail({
          kind: kind === "unsupported" ? "passkeyUnsupported" : "passkeyFailed",
        });
        return;
      }
      const outcome = await verify(options, assertion);
      if (outcome.kind === "failed") {
        fail(outcome.failure);
        return;
      }
      if (outcome.kind === "mfa") {
        requireMfa(outcome.methods);
        return;
      }
      await finish();
    } finally {
      runningRef.current = false;
    }
  }, [fail, finish, requireMfa, verify]);

  return {
    cancelled,
    failure,
    lockRemaining: lock.remaining,
    pending,
    retrySession: finish,
    signIn,
    stopBackground,
  };
}

function useCodeCooldown() {
  const { remaining, start: startCountdown } = useCountdown();
  const [hasRequested, setHasRequested] = useState(false);

  const start = useCallback(() => {
    startCountdown(OTP_COOLDOWN_SECONDS);
    setHasRequested(true);
  }, [startCountdown]);

  return { hasRequested, remaining, start };
}

type StartEmailChallenge = (
  input: { email: string },
  options: APIRequestOptions,
) => Promise<AuthSignupChallengeResponse>;

type TransactionOwnerRef = RefObject<symbol | null>;

type ChallengeOutcome =
  "sent" | "invalidEmail" | "ssoRequired" | "failed" | "stale";

// useEmailChallenge quản lý vòng đời yêu cầu mã OTP email, bộ đếm ngược gửi lại mã và thời hạn hiệu lực.
function useEmailChallenge(
  startChallenge: StartEmailChallenge,
  ownerRef: TransactionOwnerRef,
) {
  const [ownerToken] = useState(() => Symbol("auth-transaction"));
  const generationRef = useRef(0);
  const [challenge, setChallenge] = useState<SignUpChallenge | null>(null);
  const [expired, setExpired] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [notice, setNotice] = useState<CodeNotice | null>(null);
  const cooldown = useCountdown();
  const { reset: resetCooldown, start: startCooldown } = cooldown;

  useEffect(() => {
    if (!challenge) return;
    const timer = window.setTimeout(
      () => setExpired(true),
      Math.min(challenge.expiresInSeconds, MAX_RETRY_AFTER_SECONDS) * 1000,
    );
    return () => window.clearTimeout(timer);
  }, [challenge]);

  const invalidate = useCallback(() => {
    generationRef.current += 1;
    setChallenge(null);
    setExpired(false);
    setNotice(null);
    setRequesting(false);
    resetCooldown();
  }, [resetCooldown]);

  async function issue(email: string) {
    const options = { baseUrl: getApiBaseUrl() };
    if (!challenge || ownerRef.current !== ownerToken) {
      return startChallenge({ email }, options);
    }
    try {
      return await resendAuthChallenge(options);
    } catch (error) {
      if (error instanceof APIRequestError && error.status === 400) {
        return startChallenge({ email }, options);
      }
      throw error;
    }
  }

  async function request(email: string): Promise<ChallengeOutcome> {
    const generation = ++generationRef.current;
    const isStale = () => generation !== generationRef.current;
    setRequesting(true);
    setNotice(null);
    try {
      const result = await issue(email);
      if (isStale()) return "stale";
      ownerRef.current = ownerToken;
      setChallenge({
        expiresInSeconds: result.expires_in_seconds,
        id: result.challenge_id,
      });
      setExpired(false);
      startCooldown(result.cooldown_seconds);
      setNotice({
        kind: "sent",
        minutes: Math.max(1, Math.ceil(result.expires_in_seconds / 60)),
      });
      return "sent";
    } catch (error) {
      if (isStale()) return "stale";
      const failure = authFailureFrom(error);
      if (failure.kind === "badRequest") return "invalidEmail";
      const retryAfter = retryAfterOf(failure);
      if (retryAfter) startCooldown(retryAfter);
      setNotice({ kind: "failure", failure });
      return failure.kind === "ssoRequired" ? "ssoRequired" : "failed";
    } finally {
      if (!isStale()) setRequesting(false);
    }
  }

  return {
    challenge,
    cooldownRemaining: cooldown.remaining,
    expired,
    invalidate,
    notice,
    request,
    requesting,
  };
}

type EmailChallenge = ReturnType<typeof useEmailChallenge>;

function challengeNoticeView(
  c: SignInCopy,
  code: EmailChallenge,
): { error: boolean; text: string } | null {
  if (code.challenge && code.expired) {
    return { error: true, text: c.codeExpired };
  }
  switch (code.notice?.kind) {
    case "sent":
      return {
        error: false,
        text: formatCopy(c.codeSent, { minutes: code.notice.minutes }),
      };
    case "failure":
      return { error: true, text: failureText(c, code.notice.failure) };
    default:
      return null;
  }
}

function challengeButtonLabel(c: SignInCopy, code: EmailChallenge) {
  if (code.requesting) return c.sendingCode;
  if (code.cooldownRemaining > 0) {
    return formatCopy(c.codeCountdown, { seconds: code.cooldownRemaining });
  }
  return code.challenge ? c.resendCode : c.getCode;
}

function codeErrorFor(code: EmailChallenge, otp: string): CopyKey | undefined {
  if (!code.challenge) return "errorCodeRequired";
  if (code.expired) return "errorCodeExpired";
  return OTP_PATTERN.test(otp.trim()) ? undefined : "errorOtp";
}

export interface SchoolSSOOptions {
  returnTo: string;
}

interface SchoolSSORoute {
  domain: string;
  provider: "google" | "microsoft";
  required: boolean;
}

type SchoolSSOState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "route"; email: string; focus: boolean; route: SchoolSSORoute }
  | { kind: "none" }
  | { kind: "failed"; failure: AuthFailure };

// useSchoolSSO phát hiện tên miền trường học bắt buộc đăng nhập một lần (Home Realm Discovery) và chuyển hướng sang nhà cung cấp SSO.
function useSchoolSSO(
  options: SchoolSSOOptions | undefined,
  beforeRedirect?: () => Promise<void>,
) {
  const [state, setState] = useState<SchoolSSOState>({ kind: "idle" });
  const [redirecting, setRedirecting] = useState(false);
  const generationRef = useRef(0);
  const returnTo = options?.returnTo;

  const discover = useCallback(
    async (email: string, focus = false) => {
      if (returnTo === undefined) return;
      const generation = ++generationRef.current;
      setState({ kind: "checking" });
      try {
        const { kind, sso } = await discoverAuthIdentifier(
          { identifier: email },
          { baseUrl: getApiBaseUrl() },
        );
        if (generation !== generationRef.current) return;
        if (kind === "email" && sso.available && sso.provider && sso.domain) {
          setState({
            kind: "route",
            email,
            focus,
            route: {
              domain: sso.domain,
              provider: sso.provider,
              required: sso.required,
            },
          });
          return;
        }
        setState({ kind: "none" });
      } catch (error) {
        if (generation !== generationRef.current) return;
        const failure = authFailureFrom(error);
        setState({
          kind: "failed",
          failure:
            failure.kind === "badRequest" ? { kind: "generic" } : failure,
        });
      }
    },
    [returnTo],
  );

  const reset = useCallback(() => {
    generationRef.current += 1;
    setState((current) =>
      current.kind === "idle" ? current : { kind: "idle" },
    );
  }, []);

  const continueWith = useCallback(
    async (email: string, route: SchoolSSORoute) => {
      if (returnTo === undefined) return;
      setRedirecting(true);
      await beforeRedirect?.();
      window.location.assign(
        buildOAuthStartURL(
          route.provider,
          {
            domain: route.domain,
            intent: "login",
            loginHint: email,
            returnTo,
          },
          { baseUrl: getApiBaseUrl() },
        ),
      );
    },
    [beforeRedirect, returnTo],
  );

  return {
    continueWith,
    discover,
    enabled: returnTo !== undefined,
    redirecting,
    reset,
    state,
  };
}

type SchoolSSO = ReturnType<typeof useSchoolSSO>;

function schoolSSOProviderName(provider: SchoolSSORoute["provider"]) {
  return provider === "microsoft" ? "Microsoft" : "Google";
}

function SchoolSSONotice({ sso }: { sso: SchoolSSO }) {
  const c = useSignInCopy();
  const continueRef = useRef<HTMLButtonElement>(null);
  const { state } = sso;
  const focusContinue = state.kind === "route" && state.focus;

  useEffect(() => {
    if (focusContinue) continueRef.current?.focus();
  }, [focusContinue, state]);

  if (!sso.enabled) return null;
  let text = "";
  if (state.kind === "checking") text = c.schoolSSOChecking;
  else if (state.kind === "none") text = c.schoolSSONone;
  else if (state.kind === "failed") text = failureText(c, state.failure);
  else if (state.kind === "route") {
    text = formatCopy(
      state.route.required ? c.schoolSSORequired : c.schoolSSOOptional,
      {
        domain: state.route.domain,
        provider: schoolSSOProviderName(state.route.provider),
      },
    );
  }
  return (
    <div className="sign-in-sso">
      <p
        aria-live="polite"
        className={
          text
            ? "sign-in-form__alert sign-in-form__alert--info sign-in-sso__status"
            : "sign-in-sso__status"
        }
        role="status"
      >
        {text}
      </p>
      {state.kind === "route" ? (
        <button
          aria-disabled={sso.redirecting || undefined}
          className="sign-in-button sign-in-button--primary sign-in-sso__continue"
          onClick={() => {
            if (!sso.redirecting)
              void sso.continueWith(state.email, state.route);
          }}
          ref={continueRef}
          type="button"
        >
          <School aria-hidden="true" className="sign-in-sso__mark" />
          <span>
            {sso.redirecting
              ? c.schoolSSORedirecting
              : formatCopy(c.schoolSSOContinue, {
                  provider: schoolSSOProviderName(state.route.provider),
                })}
          </span>
        </button>
      ) : null}
    </div>
  );
}

const SchoolSSOFallbackContext = createContext<string | undefined>(undefined);

interface FormAlertProps {
  failure: AuthFailure;
  onRetrySession?: () => void;
}

function FormAlert({ failure, onRetrySession }: FormAlertProps) {
  const c = useSignInCopy();
  const ssoFallbackPath = useContext(SchoolSSOFallbackContext);
  const ssoRequired = isSsoRequired(failure);
  const leaveForSchoolSSO = ssoRequired && ssoFallbackPath !== undefined;
  return (
    <div
      className={
        failure.kind === "mfaRequired" ||
        failure.kind === "mfaExpired" ||
        failure.kind === "mfaRecoveryExpired" ||
        ssoRequired
          ? "sign-in-form__alert sign-in-form__alert--info"
          : "sign-in-form__alert"
      }
      role="alert"
    >
      <p>
        {leaveForSchoolSSO ? c.ssoRequiredSignInPage : failureText(c, failure)}
      </p>
      {failure.kind === "session" && onRetrySession ? (
        <button
          className="sign-in-button sign-in-button--outline"
          onClick={onRetrySession}
          type="button"
        >
          {c.retry}
        </button>
      ) : null}
      {leaveForSchoolSSO ? (
        <Link
          className="sign-in-button sign-in-button--outline"
          to={ssoFallbackPath}
        >
          {c.ssoBackToSignIn}
        </Link>
      ) : null}
    </div>
  );
}

// SignInPage là thành phần gốc của trang Đăng nhập / Đăng ký, kiểm tra phiên hiện có và nạp danh sách phương thức xác thực máy chủ bật.
export function SignInPage() {
  const location = useLocation();
  const linkTarget = linkPendingTarget(location.search);
  if (linkTarget) {
    return <Navigate replace to={linkTarget} />;
  }
  const registrationTarget = registrationPendingTarget(location.search);
  if (registrationTarget) {
    return <Navigate replace to={registrationTarget} />;
  }
  return <SignInScreen />;
}

const DESKTOP_FIELD_AUTOFOCUS_QUERY =
  "(min-width: 960px) and (hover: hover) and (pointer: fine)";

function prefersFieldAutofocus() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia(DESKTOP_FIELD_AUTOFOCUS_QUERY).matches
  );
}

// SignInScreen bố trí khung hai cột (trình chiếu giới thiệu bên trái và biểu mẫu xác thực ưu tiên bàn phím bên phải).
function SignInScreen() {
  const c = useSignInCopy();
  const {
    completeNativeSignIn,
    resetAfterPasswordRecovery,
    signIn,
    status: sessionStatus,
  } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = readReturnTo(location.state);
  const { reload: reloadProviders, state: providersState } = useAuthProviders();
  const [view, setView] = useState<"login" | "signup">("login");
  const [focusFormOnMount, setFocusFormOnMount] = useState(
    prefersFieldAutofocus,
  );
  const [callbackError] = useState(() => readCallbackError(location.search));
  const [resumePendingMfa] = useState(
    () => new URLSearchParams(location.search).get("mfa") === "pending",
  );
  const heroTitleId = useId();

  const linkEmailUnverified =
    callbackError === "email_unverified" && sessionStatus === "authenticated";
  useEffect(() => {
    if (!linkEmailUnverified) return;
    void navigate(LINK_EMAIL_UNVERIFIED_TARGET, { replace: true });
  }, [linkEmailUnverified, navigate]);

  const searchParams = new URLSearchParams(location.search);
  const hasTransientParam =
    searchParams.has("error") || searchParams.has("mfa");
  useEffect(() => {
    if (!hasTransientParam || linkEmailUnverified) return;
    void navigate(
      {
        hash: location.hash,
        pathname: location.pathname,
        search: searchWithoutTransientParams(location.search),
      },
      { replace: true, state: location.state as unknown },
    );
  }, [
    hasTransientParam,
    linkEmailUnverified,
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);

  const startSignIn = useCallback(() => signIn(returnTo), [returnTo, signIn]);
  const startProviderSignIn = useCallback(
    (provider: "facebook" | "google" | "microsoft") => {
      window.location.assign(
        buildOAuthStartURL(
          provider,
          { intent: "login", returnTo },
          { baseUrl: getApiBaseUrl() },
        ),
      );
    },
    [returnTo],
  );
  const startGoogleSignIn = useCallback(
    () => startProviderSignIn("google"),
    [startProviderSignIn],
  );
  const startFacebookSignIn = useCallback(
    () => startProviderSignIn("facebook"),
    [startProviderSignIn],
  );
  const startMicrosoftSignIn = useCallback(
    () => startProviderSignIn("microsoft"),
    [startProviderSignIn],
  );
  const finishNativeSignIn = useCallback(
    async (options?: NativeSignInOptions) => {
      await completeNativeSignIn();
      void navigate(
        options?.returnTo ? sanitizeReturnTo(options.returnTo) : returnTo,
        { replace: true },
      );
    },
    [completeNativeSignIn, navigate, returnTo],
  );

  const providers =
    providersState.status === "ready" ? providersState.providers : null;
  const ssoDomainsEnabled = providers?.sso_domains_enabled === true;
  const schoolSSO = useMemo<SchoolSSOOptions | undefined>(
    () => (ssoDomainsEnabled ? { returnTo } : undefined),
    [returnTo, ssoDomainsEnabled],
  );

  function switchView() {
    setFocusFormOnMount(true);
    setView((current) => (current === "login" ? "signup" : "login"));
  }

  return (
    <main className="sign-in">
      <section
        aria-busy={providersState.status === "loading" || undefined}
        aria-label={c.panelLabel}
        className="sign-in__panel"
      >
        <div className="sign-in__panel-inner">
          <div className="sign-in__brand-row">
            <div className="sign-in__brand">
              <img
                alt=""
                className="sign-in__brand-logo"
                decoding="async"
                height={48}
                src={LOGO_SRC}
                width={48}
              />
              <p className="sign-in__brand-name">{c.brandName}</p>
            </div>
            <button
              className="sign-in__switch"
              onClick={switchView}
              type="button"
            >
              {view === "login" ? c.signUp : c.logIn}
            </button>
          </div>

          {providersState.status === "loading" ? (
            <p className="visually-hidden" role="status">
              {c.providersLoading}
            </p>
          ) : null}
          {providersState.status === "error" ? (
            <div className="sign-in-status" role="alert">
              <p>{c.providersError}</p>
              <button
                className="sign-in-button sign-in-button--outline"
                onClick={reloadProviders}
                type="button"
              >
                {c.retry}
              </button>
            </div>
          ) : null}
          {callbackError ? (
            <div
              className="sign-in-status sign-in-status--callback"
              role="alert"
            >
              <p>{c[CALLBACK_ERROR_COPY[callbackError]]}</p>
            </div>
          ) : null}

          {view === "login" ? (
            <LoginForm
              autoFocus={focusFormOnMount}
              emailCodeEnabled={providers?.email_code_enabled === true}
              mode={loginModeFor(providers)}
              onAuthenticated={finishNativeSignIn}
              onFacebookSignIn={startFacebookSignIn}
              onGoogleSignIn={startGoogleSignIn}
              onMicrosoftSignIn={startMicrosoftSignIn}
              onPasswordReset={resetAfterPasswordRecovery}
              onSignIn={startSignIn}
              passkeyAutofill={sessionStatus === "unauthenticated"}
              passkeysEnabled={providers?.passkeys_enabled === true}
              passwordMinLength={passwordMinLengthFor(providers)}
              phoneAllowedCountries={providers?.phone_allowed_countries}
              phoneEnabled={providers?.phone_enabled === true}
              recoveryEnabled={providers?.password_recovery_enabled === true}
              resumePendingMfa={resumePendingMfa}
              schoolSSO={schoolSSO}
              social={socialAvailabilityFor(providers)}
            />
          ) : (
            <SignUpForm
              autoFocus={focusFormOnMount}
              mode={signUpModeFor(providers)}
              onAuthenticated={finishNativeSignIn}
              onSignIn={startSignIn}
              onTermsChanged={reloadProviders}
              passwordMinLength={passwordMinLengthFor(providers)}
              schoolSSO={schoolSSO}
              termsVersion={providers?.legal_terms_version ?? null}
            />
          )}
        </div>
      </section>

      <section className="sign-in__hero" aria-labelledby={heroTitleId}>
        <h1 className="sign-in__title" id={heroTitleId}>
          {[
            { accent: false, text: c.titleLead },
            { accent: true, text: c.titleAccent },
            { accent: false, text: c.titleTail },
          ]
            .filter((part) => part.text)
            .map((part, index) => (
              <Fragment key={part.text}>
                {index > 0 ? " " : null}
                <span
                  className={
                    part.accent
                      ? "sign-in__title-part sign-in__title-accent"
                      : "sign-in__title-part"
                  }
                >
                  {part.text}
                </span>
              </Fragment>
            ))}
        </h1>
        <p className="sign-in__subtitle">{c.subtitle}</p>
        <LoginImageSlider />
      </section>
    </main>
  );
}

// LoginImageSlider hiển thị khung hình minh họa tính năng nền tảng trên màn hình rộng.
function LoginImageSlider() {
  const c = useSignInCopy();
  return (
    <SignInSlider
      labels={{
        goToSlide: (index) => formatCopy(c.goToSlide, { index }),
        next: c.nextSlide,
        pause: c.pauseSlides,
        play: c.playSlides,
        previous: c.previousSlide,
        region: c.sliderLabel,
        slideFailed: c.slideFailed,
        slidePosition: (current, total) =>
          formatCopy(c.slidePosition, { current, total }),
      }}
      slides={SLIDES.map((slide) => ({ alt: c[slide.altKey], src: slide.src }))}
    />
  );
}

export interface NativeSignInOptions {
  returnTo?: string;
}

function searchWithoutTransientParams(search: string) {
  const params = new URLSearchParams(searchWithoutCallbackError(search));
  params.delete("mfa");
  const next = params.toString();
  return next ? `?${next}` : "";
}

export interface LoginFormProps {
  autoFocus: boolean;
  emailCodeEnabled: boolean;
  mode: LoginMode;
  onAuthenticated: (options?: NativeSignInOptions) => Promise<void>;
  onFacebookSignIn?: () => void;
  onGoogleSignIn?: () => void;
  onMicrosoftSignIn?: () => void;
  onPasswordReset: () => Promise<void>;
  onSignIn: () => void;
  passkeysEnabled?: boolean;
  passkeyAutofill?: boolean;
  passwordMinLength: number;
  phoneAllowedCountries?: readonly string[];
  phoneEnabled?: boolean;
  recoveryEnabled: boolean;
  resumePendingMfa?: boolean;
  schoolSSO?: SchoolSSOOptions;
  schoolSSOFallbackPath?: string;
  sessionPersistence?: "persistent" | "optIn";
  showLegalNotice?: boolean;
  social: SocialAvailability;
}

type MfaView =
  | { kind: "loading" }
  | { kind: "loadError" }
  | {
      kind: "challenge";
      expiresInSeconds: number;
      id: number;
      methods: readonly MFAMethod[];
    };

type LoginField = "identifier" | "password";
type LoginErrors = Partial<Record<LoginField, CopyKey>>;
type LoginMethod = "password" | "emailCode" | "phone";

// LoginForm kết xuất biểu mẫu đăng nhập đa phương thức và chuyển bước sang xác thực hai lớp (MFA) khi tài khoản yêu cầu.
export function LoginForm(props: LoginFormProps) {
  const ssoFallbackPath =
    props.schoolSSO === undefined ? props.schoolSSOFallbackPath : undefined;
  return (
    <SchoolSSOFallbackContext.Provider value={ssoFallbackPath}>
      <LoginFormBody {...props} />
    </SchoolSSOFallbackContext.Provider>
  );
}

function LoginFormBody({
  autoFocus,
  emailCodeEnabled,
  mode,
  onAuthenticated,
  onFacebookSignIn,
  onGoogleSignIn,
  onMicrosoftSignIn,
  onPasswordReset,
  onSignIn,
  passkeysEnabled = false,
  passkeyAutofill = true,
  passwordMinLength,
  phoneAllowedCountries,
  phoneEnabled = false,
  recoveryEnabled,
  resumePendingMfa = false,
  schoolSSO,
  sessionPersistence = "persistent",
  showLegalNotice = true,
  social,
}: LoginFormProps) {
  const c = useSignInCopy();
  const ids = {
    heading: useId(),
    identifier: useId(),
    password: useId(),
    keepSignedInHint: useId(),
  };
  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const transactionOwnerRef = useRef<symbol | null>(null);
  const focusIdentifierOnCloseRef = useRef(false);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const {
    conceal: concealPassword,
    setVisible: setPasswordVisible,
    visible: passwordVisible,
  } = usePasswordReveal();
  const [keepSignedInChecked, setKeepSignedInChecked] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [method, setMethod] = useState<LoginMethod>("password");
  const [methodSwitched, setMethodSwitched] = useState(false);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [passwordResetDone, setPasswordResetDone] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<SignInLegalTab>("agreement");
  const legalReturnFocusRef = useRef<HTMLElement | null>(null);
  const lock = useCountdown();
  const [webAuthnSupported] = useState(isWebAuthnSupported);
  const [mfa, setMfa] = useState<MfaView | null>(() =>
    resumePendingMfa ? { kind: "loading" } : null,
  );
  const [pendingMfaAttempt, setPendingMfaAttempt] = useState(
    resumePendingMfa ? 1 : 0,
  );
  const [refocusAfterMfa, setRefocusAfterMfa] = useState(0);
  const [identifierFocusRequest, setIdentifierFocusRequest] = useState(0);
  const [ssoRefused, setSsoRefused] = useState(false);
  const [mfaIdentifier, setMfaIdentifier] = useState("");
  const optInSession = sessionPersistence === "optIn";
  const keepSignedIn = optInSession ? keepSignedInChecked : true;
  const hrdHere = schoolSSO !== undefined;
  const isPassword = mode === "password";
  const phoneCountries = phoneCountryOptions(phoneAllowedCountries);
  const phoneAvailable = phoneEnabled && phoneCountries.length > 0;
  const usesEmailCode = emailCodeEnabled && method === "emailCode";
  const usesPhone = phoneAvailable && method === "phone";
  const passkeysActive = passkeysEnabled && webAuthnSupported;
  const nativeSession =
    usesEmailCode || usesPhone || isPassword || passkeysActive;

  const showMfaChallenge = useCallback(
    (
      methods: readonly MFAMethod[],
      expiresInSeconds = DEFAULT_MFA_EXPIRES_IN_SECONDS,
    ) => {
      setPassword("");
      concealPassword();
      setErrors({});
      setSubmitting(false);
      setPasswordResetDone(false);
      if (methods.length === 0) {
        setMfa(null);
        setFailure({ kind: "mfaRequired" });
        return;
      }
      setFailure(null);
      setMfa({ kind: "challenge", expiresInSeconds, id: Date.now(), methods });
    },
    [concealPassword],
  );

  function openSchoolSSOEntry(notice: AuthFailure | null) {
    setSsoRefused(true);
    setPassword("");
    setPasswordVisible(false);
    setErrors({});
    setSubmitting(false);
    setPasswordResetDone(false);
    setMethod("password");
    setFailure(notice);
    if (hrdHere) setIdentifierFocusRequest((value) => value + 1);
  }

  const passkey = usePasskeySignIn({
    conditional:
      passkeyAutofill &&
      !ssoRefused &&
      !usesEmailCode &&
      !usesPhone &&
      !recoverOpen &&
      mfa === null,
    enabled: passkeysActive,
    keepSignedIn: nativeSession && keepSignedIn,
    onAuthenticated,
    onMfaRequired: showMfaChallenge,
    onSsoRequired: () => openSchoolSSOEntry(null),
  });
  const stopPasskeyAutofill = passkey.stopBackground;
  const sso = useSchoolSSO(schoolSSO, stopPasskeyAutofill);
  const discoverSchoolSSO = sso.discover;

  const enterMfa = useCallback(
    async (methods: readonly MFAMethod[], verifiedIdentifier: string) => {
      setMfaIdentifier(verifiedIdentifier);
      await stopPasskeyAutofill();
      showMfaChallenge(methods);
    },
    [showMfaChallenge, stopPasskeyAutofill],
  );

  useEffect(() => {
    if (pendingMfaAttempt === 0) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const state = await getPendingMFA({
          baseUrl: getApiBaseUrl(),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (state.methods.length === 0) {
          setMfa(null);
          setFailure({ kind: "mfaExpired" });
          return;
        }
        setMfa({
          kind: "challenge",
          expiresInSeconds: state.expires_in_seconds,
          id: Date.now(),
          methods: state.methods,
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof APIRequestError && error.status === 404) {
          setMfa(null);
          setFailure({ kind: "mfaExpired" });
          return;
        }
        setMfa({ kind: "loadError" });
      }
    })();
    return () => controller.abort();
  }, [pendingMfaAttempt]);

  useEffect(() => {
    if (refocusAfterMfa > 0) identifierRef.current?.focus();
  }, [refocusAfterMfa]);

  useEffect(() => {
    if (identifierFocusRequest > 0) identifierRef.current?.focus();
  }, [identifierFocusRequest]);

  function leaveMfa(notice: AuthFailure | null) {
    setMfa(null);
    setFailure(notice);
    setRefocusAfterMfa((value) => value + 1);
  }

  function leaveMfaForSchoolSSO() {
    const email = EMAIL_PATTERN.test(mfaIdentifier) ? mfaIdentifier : "";
    setSsoRefused(true);
    setMfaIdentifier("");
    setPassword("");
    setPasswordVisible(false);
    setErrors({});
    setMethod("password");
    leaveMfa(email ? { kind: "ssoRequired" } : { kind: "ssoRequiredAccount" });
    if (email) {
      setIdentifier(email);
      void discoverSchoolSSO(email);
    }
  }

  useEffect(() => {
    if (autoFocus) identifierRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    clearLegacyRememberedEmail();
  }, []);

  useEffect(() => {
    if (methodSwitched && !usesEmailCode && !usesPhone) {
      identifierRef.current?.focus();
    }
  }, [methodSwitched, usesEmailCode, usesPhone]);

  function switchMethod(next: LoginMethod) {
    setFailure(null);
    setErrors({});
    setPassword("");
    setPasswordVisible(false);
    setMethodSwitched(true);
    if (next === "phone") void stopPasskeyAutofill();
    setMethod(next);
  }

  async function handlePasswordReset() {
    try {
      await onPasswordReset();
    } catch {
      // Lỗi gửi yêu cầu đặt lại mật khẩu đã được luồng xác thực cấp cha xử lý.
    }
    setPassword("");
    setPasswordVisible(false);
    setFailure(null);
    setErrors({});
    setMethod("password");
    setPasswordResetDone(true);
    focusIdentifierOnCloseRef.current = true;
    setRecoverOpen(false);
  }

  function openLegal(tab: SignInLegalTab, event: MouseEvent<HTMLElement>) {
    legalReturnFocusRef.current = event.currentTarget;
    setLegalTab(tab);
    setLegalOpen(true);
  }

  function clearError(field: LoginField) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function finishSession() {
    setFailure(null);
    setSubmitting(true);
    try {
      await onAuthenticated();
    } catch {
      setFailure({ kind: "session" });
      setSubmitting(false);
    }
  }

  async function signInWithPassword() {
    const trimmed = identifier.trim();
    const nextErrors: LoginErrors = {};
    if (!trimmed) nextErrors.identifier = "errorIdentifier";
    if (!password) nextErrors.password = "errorPasswordRequired";
    setErrors(nextErrors);
    if (nextErrors.identifier) {
      identifierRef.current?.focus();
      return;
    }
    if (nextErrors.password) {
      passwordRef.current?.focus();
      return;
    }

    setFailure(null);
    setPasswordResetDone(false);
    setSubmitting(true);
    let result: NativeAuthenticationResponse;
    try {
      result = await loginWithPassword(
        { identifier: trimmed, password, keep_signed_in: keepSignedIn },
        { baseUrl: getApiBaseUrl() },
      );
    } catch (error) {
      const next = authFailureFrom(error);
      const shown: AuthFailure =
        next.kind === "badRequest" ? { kind: "invalidCredentials" } : next;
      if (shown.kind === "invalidCredentials") {
        setPassword("");
        passwordRef.current?.focus();
      }
      if (shown.kind === "ssoRequired") {
        setPassword("");
        if (EMAIL_PATTERN.test(trimmed)) void discoverSchoolSSO(trimmed);
      }
      const retryAfter = retryAfterOf(shown);
      if (retryAfter) lock.start(retryAfter);
      setFailure(shown);
      setSubmitting(false);
      return;
    }

    setPassword("");
    if (result.status === "mfa_required") {
      await enterMfa(result.methods, trimmed);
      return;
    }
    await finishSession();
  }

  function checkSchoolSSO() {
    const trimmed = identifier.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setErrors((current) => ({
        ...current,
        identifier: "schoolSSOEmailRequired",
      }));
      identifierRef.current?.focus();
      return;
    }
    clearError("identifier");
    void discoverSchoolSSO(trimmed, true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordVisible(false);
    if (mode === "oidc") {
      setPassword("");
      onSignIn();
      return;
    }
    if (!isPassword || submitting || lock.remaining > 0) return;
    void signInWithPassword();
  }

  function errorFor(field: LoginField) {
    const key = errors[field];
    return key ? (
      <p className="sign-in-form__error" id={`${ids[field]}-error`}>
        {c[key]}
      </p>
    ) : null;
  }

  const submitDisabled =
    mode === "pending" || mode === "unavailable" || lock.remaining > 0;
  const submitLabel = submitting
    ? c.loggingIn
    : lock.remaining > 0
      ? formatCopy(c.submitWait, { label: c.logIn, seconds: lock.remaining })
      : c.logIn;
  const keepSignedInHint = nativeSession
    ? c.keepSignedInNativeHint
    : c.keepSignedInHint;
  const showMicrosoft = social.microsoft && onMicrosoftSignIn !== undefined;
  const showSocial = social.facebook || social.google || showMicrosoft;
  const usesOtp = usesEmailCode || usesPhone;
  const otpEntry: LoginMethod = emailCodeEnabled ? "emailCode" : "phone";
  const showOtpChannels = usesOtp && emailCodeEnabled && phoneAvailable;
  const showSchoolSSOButton = sso.enabled && !usesOtp;

  const keepSignedInOption = optInSession ? (
    <div className="sign-in-form__options">
      <label className="sign-in-check" title={keepSignedInHint}>
        <input
          aria-describedby={ids.keepSignedInHint}
          checked={nativeSession && keepSignedInChecked}
          disabled={!nativeSession}
          name="keep-signed-in"
          onChange={(event) => setKeepSignedInChecked(event.target.checked)}
          type="checkbox"
        />
        <span>{c.keepSignedIn}</span>
      </label>
      <span className="visually-hidden" id={ids.keepSignedInHint}>
        {keepSignedInHint}
      </span>
    </div>
  ) : null;
  if (mfa) {
    return (
      <div className="sign-in-form">
        {mfa.kind === "loading" ? (
          <p
            className="sign-in-form__alert sign-in-form__alert--info"
            role="status"
          >
            {c.mfaLoading}
          </p>
        ) : mfa.kind === "loadError" ? (
          <div className="sign-in-form__alert" role="alert">
            <p>{c.mfaLoadError}</p>
            <button
              className="sign-in-button sign-in-button--outline"
              onClick={() => {
                setMfa({ kind: "loading" });
                setPendingMfaAttempt((value) => value + 1);
              }}
              type="button"
            >
              {c.retry}
            </button>
            <button
              className="sign-in-mfa__back"
              onClick={() => leaveMfa(null)}
              type="button"
            >
              {c.mfaBack}
            </button>
          </div>
        ) : (
          <SignInMfaStep
            expiresInSeconds={mfa.expiresInSeconds}
            key={mfa.id}
            methods={mfa.methods}
            onAuthenticated={onAuthenticated}
            onCancel={() => leaveMfa(null)}
            onExpired={() => leaveMfa({ kind: "mfaExpired" })}
            onPasswordReset={async () => {
              setMfa(null);
              await handlePasswordReset();
            }}
            onSsoRequired={leaveMfaForSchoolSSO}
            passkeysEnabled={passkeysEnabled}
            purpose="signIn"
          />
        )}
      </div>
    );
  }

  const resetBanner = passwordResetDone ? (
    <p
      className="sign-in-form__alert sign-in-form__alert--success"
      role="status"
    >
      {c.passwordResetDone}
    </p>
  ) : null;
  const trimmedIdentifier = identifier.trim();
  const otpNotice =
    resetBanner ?? (failure ? <FormAlert failure={failure} /> : null);

  return (
    <div className="sign-in-form">
      {showOtpChannels ? (
        <div
          aria-label={c.otpChannelLabel}
          className="sign-in-form__channels"
          role="group"
        >
          <button
            aria-pressed={usesEmailCode}
            className="sign-in-form__channel"
            onClick={() => {
              if (!usesEmailCode) switchMethod("emailCode");
            }}
            type="button"
          >
            {c.otpChannelEmail}
          </button>
          <button
            aria-pressed={usesPhone}
            className="sign-in-form__channel"
            onClick={() => {
              if (!usesPhone) switchMethod("phone");
            }}
            type="button"
          >
            {c.otpChannelPhone}
          </button>
        </div>
      ) : null}
      {usesEmailCode ? (
        <EmailCodeLoginForm
          autoFocus={methodSwitched || refocusAfterMfa > 0}
          initialEmail={
            EMAIL_PATTERN.test(trimmedIdentifier) ? trimmedIdentifier : ""
          }
          keepSignedIn={keepSignedIn}
          notice={otpNotice}
          onAuthenticated={onAuthenticated}
          onMfaRequired={async (methods, email) => {
            setIdentifier(email);
            await enterMfa(methods, email);
          }}
          onEmailEdited={sso.reset}
          onSchoolSSORequired={(email) => void discoverSchoolSSO(email)}
          onVerified={(email) => {
            setPasswordResetDone(false);
            setIdentifier(email);
          }}
          options={keepSignedInOption}
          transactionOwnerRef={transactionOwnerRef}
        />
      ) : usesPhone ? (
        <SignInPhoneForm
          allowedCountries={phoneCountries}
          autoFocus={methodSwitched || refocusAfterMfa > 0}
          beforeRequest={stopPasskeyAutofill}
          keepSignedIn={keepSignedIn}
          notice={otpNotice}
          onAuthenticated={async () => {
            setPasswordResetDone(false);
            await onAuthenticated();
          }}
          onMfaRequired={async (methods) => {
            setPasswordResetDone(false);
            await enterMfa(methods, "");
          }}
          onSchoolSSORequired={() =>
            openSchoolSSOEntry({ kind: "ssoRequiredAccount" })
          }
          options={keepSignedInOption}
          transactionOwnerRef={transactionOwnerRef}
        />
      ) : (
        <form
          aria-labelledby={ids.heading}
          className="sign-in-form__stack"
          noValidate
          onSubmit={handleSubmit}
        >
          <h2 className="visually-hidden" id={ids.heading}>
            {c.loginHeading}
          </h2>
          {resetBanner}
          {mode === "unavailable" && !emailCodeEnabled && !phoneAvailable ? (
            <p className="sign-in-form__alert" role="status">
              {c.loginUnavailable}
            </p>
          ) : null}
          <div className="sign-in-form__field">
            <div className="sign-in-input-group">
              <User
                aria-hidden="true"
                className="sign-in-input-group__icon"
                focusable="false"
                size={18}
              />
              <input
                aria-describedby={
                  errors.identifier ? `${ids.identifier}-error` : undefined
                }
                aria-invalid={errors.identifier ? true : undefined}
                aria-label={c.identifierLabel}
                autoComplete={
                  passkeysEnabled ? "username webauthn" : "username"
                }
                className="sign-in-input sign-in-input--icon"
                id={ids.identifier}
                maxLength={IDENTIFIER_MAX_LENGTH}
                name="identifier"
                onChange={(event) => {
                  setIdentifier(event.target.value);
                  clearError("identifier");
                  sso.reset();
                }}
                placeholder={c.identifierPlaceholder}
                ref={identifierRef}
                spellCheck={false}
                type="text"
                value={identifier}
              />
            </div>
            {errorFor("identifier")}
          </div>
          <div className="sign-in-form__field">
            <div className="sign-in-input-group">
              <Lock
                aria-hidden="true"
                className="sign-in-input-group__icon"
                focusable="false"
                size={18}
              />
              <input
                aria-describedby={
                  errors.password ? `${ids.password}-error` : undefined
                }
                aria-invalid={errors.password ? true : undefined}
                aria-label={c.passwordLabel}
                autoComplete="current-password"
                className="sign-in-input sign-in-input--icon sign-in-input--toggle"
                id={ids.password}
                name="password"
                onChange={(event) => {
                  setPassword(event.target.value);
                  clearError("password");
                }}
                placeholder={c.passwordPlaceholder}
                ref={passwordRef}
                spellCheck={false}
                type={passwordVisible ? "text" : "password"}
                value={password}
              />
              <PasswordRevealButton
                controls={ids.password}
                onConceal={concealPassword}
                onReveal={() => setPasswordVisible(true)}
                visible={passwordVisible}
              />
            </div>
            {errorFor("password")}
          </div>
          {failure ? (
            <FormAlert
              failure={failure}
              onRetrySession={() => void finishSession()}
            />
          ) : null}
          <button
            aria-disabled={submitting || undefined}
            className="sign-in-button sign-in-button--primary sign-in-form__submit"
            disabled={submitDisabled}
            type="submit"
          >
            {submitLabel}
          </button>
          {keepSignedInOption}
        </form>
      )}

      <Dialog onOpenChange={setRecoverOpen} open={recoverOpen}>
        <div className="sign-in-form__utility">
          <DialogTrigger asChild>
            <button className="sign-in-form__link" type="button">
              {c.forgotPassword}
            </button>
          </DialogTrigger>
          {emailCodeEnabled || phoneAvailable ? (
            <button
              className="sign-in-form__link sign-in-form__link--end"
              onClick={() => switchMethod(usesOtp ? "password" : otpEntry)}
              type="button"
            >
              {usesOtp ? c.usePassword : c.useOtp}
            </button>
          ) : null}
        </div>
        <DialogContent
          aria-modal="true"
          className="sign-in-recover"
          hideClose
          onCloseAutoFocus={(event) => {
            if (!focusIdentifierOnCloseRef.current) return;
            focusIdentifierOnCloseRef.current = false;
            event.preventDefault();
            identifierRef.current?.focus();
          }}
        >
          {recoveryEnabled ? (
            <NativeRecoverPasswordForm
              onAuthenticated={onAuthenticated}
              onPasswordReset={handlePasswordReset}
              passkeysEnabled={passkeysEnabled}
              passwordMinLength={passwordMinLength}
              schoolSSO={schoolSSO}
              transactionOwnerRef={transactionOwnerRef}
            />
          ) : (
            <RecoverPasswordForm onSignIn={onSignIn} />
          )}
        </DialogContent>
      </Dialog>

      {sso.enabled ? (
        <div className="sign-in-form__sso-notice">
          <SchoolSSONotice sso={sso} />
        </div>
      ) : null}

      {showSocial ? (
        <>
          <div className="sign-in-divider">
            <span>{c.or}</span>
          </div>

          <div className="sign-in-form__social">
            {social.google ? (
              <button
                className="sign-in-button sign-in-button--google"
                disabled={social.disabled}
                onClick={
                  social.googleFederation && onGoogleSignIn
                    ? onGoogleSignIn
                    : onSignIn
                }
                type="button"
              >
                <GoogleMark />
                <span>{c.google}</span>
              </button>
            ) : null}
            {showMicrosoft ? (
              <button
                className="sign-in-button sign-in-button--microsoft"
                disabled={social.disabled}
                onClick={onMicrosoftSignIn}
                type="button"
              >
                <MicrosoftMark />
                <span>{c.microsoft}</span>
              </button>
            ) : null}
            {social.facebook ? (
              <button
                className="sign-in-button sign-in-button--facebook"
                disabled={social.disabled}
                onClick={
                  social.facebookFederation && onFacebookSignIn
                    ? onFacebookSignIn
                    : onSignIn
                }
                type="button"
              >
                <FacebookMark />
                <span>{c.facebook}</span>
              </button>
            ) : null}
          </div>
        </>
      ) : null}

      {passkeysActive || showSchoolSSOButton ? (
        <div className="sign-in-form__secondary">
          <div className="sign-in-form__secondary-actions">
            {passkeysActive ? (
              <button
                aria-disabled={passkey.pending || undefined}
                className="sign-in-form__text-action"
                disabled={passkey.lockRemaining > 0}
                onClick={() => {
                  if (!passkey.pending) void passkey.signIn();
                }}
                type="button"
              >
                <KeyRound
                  aria-hidden="true"
                  className="sign-in-form__text-action-icon"
                  focusable="false"
                  size={16}
                />
                <span>
                  {passkey.pending
                    ? c.passkeyWaiting
                    : passkey.lockRemaining > 0
                      ? formatCopy(c.submitWait, {
                          label: c.passkeySignIn,
                          seconds: passkey.lockRemaining,
                        })
                      : c.passkeySignIn}
                </span>
              </button>
            ) : null}
            {showSchoolSSOButton ? (
              <button
                className="sign-in-form__text-action"
                onClick={checkSchoolSSO}
                type="button"
              >
                <School
                  aria-hidden="true"
                  className="sign-in-form__text-action-icon"
                  focusable="false"
                  size={16}
                />
                <span>{c.schoolSSOButton}</span>
              </button>
            ) : null}
          </div>
          {passkeysActive ? (
            <p
              aria-live="polite"
              className="sign-in-form__passkey-notice"
              role="status"
            >
              {passkey.cancelled ? c.passkeyCancelled : null}
            </p>
          ) : null}
          {passkeysActive && passkey.failure ? (
            <FormAlert
              failure={passkey.failure}
              onRetrySession={() => void passkey.retrySession()}
            />
          ) : null}
        </div>
      ) : null}

      {showLegalNotice ? (
        <>
          <p className="sign-in-form__social-legal">
            {c.socialLegalLead}
            <button
              aria-haspopup="dialog"
              className="sign-in-check__link"
              onClick={(event) => openLegal("agreement", event)}
              type="button"
            >
              {c.userAgreement}
            </button>
            {c.termsJoin}
            <button
              aria-haspopup="dialog"
              className="sign-in-check__link"
              onClick={(event) => openLegal("privacy", event)}
              type="button"
            >
              {c.privacyPolicy}
            </button>
            {c.socialLegalTail}
          </p>
          <SignInLegalDialog
            activeTab={legalTab}
            onAccept={() => undefined}
            onOpenChange={setLegalOpen}
            onTabChange={setLegalTab}
            open={legalOpen}
            returnFocusRef={legalReturnFocusRef}
          />
        </>
      ) : null}
    </div>
  );
}

interface EmailCodeLoginFormProps {
  onEmailEdited?: () => void;
  onSchoolSSORequired?: (email: string) => void;
  autoFocus: boolean;
  initialEmail: string;
  keepSignedIn: boolean;
  notice: ReactNode;
  onAuthenticated: () => Promise<void>;
  onMfaRequired: (
    methods: readonly MFAMethod[],
    email: string,
  ) => Promise<void>;
  onVerified: (email: string) => void;
  options: ReactNode;
  transactionOwnerRef: TransactionOwnerRef;
}

type EmailCodeField = "email" | "otp";
type EmailCodeErrors = Partial<Record<EmailCodeField, CopyKey>>;

// EmailCodeLoginForm xử lý luồng đăng nhập không mật khẩu bằng mã xác thực 6 chữ số gửi qua email.
function EmailCodeLoginForm({
  autoFocus,
  initialEmail,
  keepSignedIn,
  notice,
  onAuthenticated,
  onEmailEdited,
  onMfaRequired,
  onSchoolSSORequired,
  onVerified,
  options,
  transactionOwnerRef,
}: EmailCodeLoginFormProps) {
  const c = useSignInCopy();
  const ids = {
    heading: useId(),
    email: useId(),
    otp: useId(),
    codeNotice: useId(),
  };
  const emailRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [errors, setErrors] = useState<EmailCodeErrors>({});
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const code = useEmailChallenge(startEmailCodeLogin, transactionOwnerRef);
  const lock = useCountdown();

  useEffect(() => {
    if (autoFocus) emailRef.current?.focus();
  }, [autoFocus]);

  function clearError(field: EmailCodeField) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function sendCode(trimmedEmail: string) {
    if (isSsoRequired(failure)) setFailure(null);
    const outcome = await code.request(trimmedEmail);
    if (outcome === "sent") {
      clearError("otp");
      otpRef.current?.focus();
    } else if (outcome === "invalidEmail") {
      setErrors((current) => ({ ...current, email: "errorEmail" }));
      emailRef.current?.focus();
    } else if (outcome === "failed" || outcome === "ssoRequired") {
      emailRef.current?.focus();
      if (outcome === "ssoRequired") {
        setFailure({ kind: "ssoRequired" });
        onSchoolSSORequired?.(trimmedEmail);
      }
    }
  }

  function handleGetCode() {
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setErrors((current) => ({ ...current, email: "errorEmail" }));
      emailRef.current?.focus();
      return;
    }
    clearError("email");
    if (code.requesting || code.cooldownRemaining > 0) return;
    void sendCode(trimmedEmail);
  }

  async function finishSession() {
    setFailure(null);
    setSubmitting(true);
    try {
      await onAuthenticated();
    } catch {
      setFailure({ kind: "session" });
      setSubmitting(false);
    }
  }

  async function verify(challengeId: string, trimmedEmail: string) {
    setFailure(null);
    setSubmitting(true);
    let result: NativeAuthenticationResponse;
    try {
      result = await verifyEmailCodeLogin(
        {
          challenge_id: challengeId,
          code: otp.trim(),
          keep_signed_in: keepSignedIn,
        },
        { baseUrl: getApiBaseUrl() },
      );
    } catch (error) {
      const next = authFailureFrom(error);
      if (next.kind === "badRequest" || next.kind === "invalidCredentials") {
        setOtp("");
        setFailure({ kind: "codeInvalid" });
        otpRef.current?.focus();
      } else {
        const retryAfter = retryAfterOf(next);
        if (retryAfter) lock.start(retryAfter);
        setFailure(next);
        if (next.kind === "ssoRequired") onSchoolSSORequired?.(trimmedEmail);
      }
      setSubmitting(false);
      return;
    }

    setOtp("");
    if (result.status === "mfa_required") {
      setSubmitting(false);
      await onMfaRequired(result.methods, trimmedEmail);
      return;
    }
    onVerified(trimmedEmail);
    await finishSession();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || lock.remaining > 0) return;
    const trimmedEmail = email.trim();
    const nextErrors: EmailCodeErrors = {};
    if (!EMAIL_PATTERN.test(trimmedEmail)) nextErrors.email = "errorEmail";
    const otpError = codeErrorFor(code, otp);
    if (otpError) nextErrors.otp = otpError;
    setErrors(nextErrors);
    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }
    if (nextErrors.otp || !code.challenge) {
      otpRef.current?.focus();
      return;
    }
    void verify(code.challenge.id, trimmedEmail);
  }

  function errorFor(field: EmailCodeField) {
    const key = errors[field];
    return key ? (
      <p className="sign-in-form__error" id={`${ids[field]}-error`}>
        {c[key]}
      </p>
    ) : null;
  }

  const ssoNotice =
    code.notice?.kind === "failure" && isSsoRequired(code.notice.failure);
  const codeNotice = ssoNotice ? null : challengeNoticeView(c, code);
  const emailDescribedBy =
    [errors.email ? `${ids.email}-error` : "", codeNotice ? ids.codeNotice : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  const submitLabel = submitting
    ? c.loggingIn
    : lock.remaining > 0
      ? formatCopy(c.submitWait, { label: c.logIn, seconds: lock.remaining })
      : c.logIn;

  return (
    <form
      aria-labelledby={ids.heading}
      className="sign-in-form__stack"
      noValidate
      onSubmit={handleSubmit}
    >
      <h2 className="visually-hidden" id={ids.heading}>
        {c.emailCodeHeading}
      </h2>
      {notice}
      <div className="sign-in-form__field">
        <div className="sign-in-form__code-row">
          <input
            aria-describedby={emailDescribedBy}
            aria-invalid={errors.email ? true : undefined}
            aria-label={c.emailLabel}
            autoComplete="email"
            className="sign-in-input"
            id={ids.email}
            inputMode="email"
            maxLength={IDENTIFIER_MAX_LENGTH}
            name="login-email"
            onChange={(event) => {
              setEmail(event.target.value);
              clearError("email");
              onEmailEdited?.();
              if (isSsoRequired(failure)) setFailure(null);
              if (code.challenge || code.requesting) {
                code.invalidate();
                setOtp("");
              }
            }}
            placeholder={c.emailLabel}
            ref={emailRef}
            spellCheck={false}
            type="email"
            value={email}
          />
          <button
            aria-disabled={code.requesting || undefined}
            className="sign-in-button sign-in-button--code"
            disabled={code.cooldownRemaining > 0}
            onClick={handleGetCode}
            type="button"
          >
            {challengeButtonLabel(c, code)}
          </button>
        </div>
        {errorFor("email")}
        <div aria-live="polite">
          {codeNotice ? (
            <p
              className={
                codeNotice.error
                  ? "sign-in-form__hint sign-in-form__hint--error"
                  : "sign-in-form__hint"
              }
              id={ids.codeNotice}
            >
              {codeNotice.text}
            </p>
          ) : null}
        </div>
      </div>

      <div className="sign-in-form__field">
        <input
          aria-describedby={errors.otp ? `${ids.otp}-error` : undefined}
          aria-invalid={errors.otp ? true : undefined}
          aria-label={c.otpLabel}
          autoComplete="one-time-code"
          className="sign-in-input sign-in-input--otp"
          id={ids.otp}
          inputMode="numeric"
          maxLength={6}
          name="login-otp"
          onChange={(event) => {
            setOtp(event.target.value);
            clearError("otp");
          }}
          placeholder={c.otpPlaceholder}
          ref={otpRef}
          type="text"
          value={otp}
        />
        {errorFor("otp")}
      </div>

      {failure ? (
        <FormAlert
          failure={failure}
          onRetrySession={() => void finishSession()}
        />
      ) : null}
      <button
        aria-disabled={submitting || undefined}
        className="sign-in-button sign-in-button--primary sign-in-form__submit"
        disabled={lock.remaining > 0}
        type="submit"
      >
        {submitLabel}
      </button>
      {options}
    </form>
  );
}

type SignUpStep = "email" | "code" | "account";
type SignUpField = "fullName" | "email" | "otp" | "password" | "terms";
type SignUpErrors = Partial<Record<SignUpField, CopyKey>>;
const ACCOUNT_FIELD_ORDER: readonly SignUpField[] = [
  "fullName",
  "password",
  "terms",
];

interface SignUpFormProps {
  autoFocus: boolean;
  mode: SignUpMode;
  onAuthenticated: () => Promise<void>;
  onSignIn: () => void;
  onTermsChanged: () => void;
  passwordMinLength: number;
  schoolSSO?: SchoolSSOOptions;
  termsVersion: string | null;
}

interface SignUpChallenge {
  expiresInSeconds: number;
  id: string;
}

type SignUpCodeChallenge = SignUpChallenge & { email: string };

type CodeNotice =
  | { kind: "legacy" }
  | { kind: "sent"; minutes: number }
  | { kind: "failure"; failure: AuthFailure };

// SignUpForm điều phối quy trình đăng ký tài khoản mới qua 3 bước: nhập email & đồng ý điều khoản -> xác minh OTP -> đặt họ tên & mật khẩu.
function SignUpForm({
  autoFocus,
  mode,
  onAuthenticated,
  onSignIn,
  onTermsChanged,
  passwordMinLength,
  schoolSSO,
  termsVersion,
}: SignUpFormProps) {
  const c = useSignInCopy();
  const ids = {
    fullName: useId(),
    email: useId(),
    otp: useId(),
    password: useId(),
    terms: useId(),
    termsText: useId(),
    codeNotice: useId(),
    instructions: useId(),
  };
  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);
  const legalReturnFocusRef = useRef<HTMLElement | null>(null);
  const codeRequestGenerationRef = useRef(0);
  const sso = useSchoolSSO(schoolSSO);
  const discoverSchoolSSO = sso.discover;
  const [step, setStep] = useState<SignUpStep>("email");
  const [focusRequest, setFocusRequest] = useState<{
    field: SignUpField;
    seq: number;
  } | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const {
    conceal: concealPassword,
    setVisible: setPasswordVisible,
    visible: passwordVisible,
  } = usePasswordReveal();
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsReconsent, setTermsReconsent] = useState(false);
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [codeNotice, setCodeNotice] = useState<CodeNotice | null>(null);
  const [challenge, setChallenge] = useState<SignUpCodeChallenge | null>(null);
  const [challengeExpired, setChallengeExpired] = useState(false);
  const [requestingCode, setRequestingCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<SignInLegalTab>("agreement");
  const cooldown = useCountdown();
  const submitLock = useCountdown();
  const isNative = mode === "native";
  const inactive = mode === "pending" || mode === "unavailable";

  useEffect(() => {
    if (autoFocus) emailRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!focusRequest) return;
    const fieldRefs = {
      fullName: fullNameRef,
      email: emailRef,
      otp: otpRef,
      password: passwordRef,
      terms: termsRef,
    };
    fieldRefs[focusRequest.field].current?.focus();
  }, [focusRequest]);

  useEffect(() => {
    if (!challenge) return;
    const timer = window.setTimeout(
      () => setChallengeExpired(true),
      Math.min(challenge.expiresInSeconds, MAX_RETRY_AFTER_SECONDS) * 1000,
    );
    return () => window.clearTimeout(timer);
  }, [challenge]);

  function requestFocus(field: SignUpField) {
    setFocusRequest((current) => ({ field, seq: (current?.seq ?? 0) + 1 }));
  }

  function goToStep(next: SignUpStep, focus: SignUpField) {
    concealPassword();
    setStep(next);
    requestFocus(focus);
  }

  function clearError(field: SignUpField) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function invalidateChallenge() {
    codeRequestGenerationRef.current += 1;
    setChallenge(null);
    setChallengeExpired(false);
    setCodeNotice(null);
    setRequestingCode(false);
    setOtp("");
    cooldown.reset();
  }

  async function requestChallenge(
    trimmedEmail: string,
  ): Promise<AuthSignupChallengeResponse> {
    const options = { baseUrl: getApiBaseUrl() };
    if (!challenge) {
      return startEmailSignup({ email: trimmedEmail }, options);
    }
    try {
      return await resendAuthChallenge(options);
    } catch (error) {
      if (error instanceof APIRequestError && error.status === 400) {
        return startEmailSignup({ email: trimmedEmail }, options);
      }
      throw error;
    }
  }

  async function sendCode(trimmedEmail: string, origin: "email" | "code") {
    const generation = ++codeRequestGenerationRef.current;
    const isStale = () => generation !== codeRequestGenerationRef.current;
    setRequestingCode(true);
    setCodeNotice(null);
    try {
      const result =
        origin === "email"
          ? await startEmailSignup(
              { email: trimmedEmail },
              { baseUrl: getApiBaseUrl() },
            )
          : await requestChallenge(trimmedEmail);
      if (isStale()) return;
      setChallenge({
        email: trimmedEmail,
        expiresInSeconds: result.expires_in_seconds,
        id: result.challenge_id,
      });
      setChallengeExpired(false);
      cooldown.start(result.cooldown_seconds);
      clearError("otp");
      if (origin === "email") goToStep("code", "otp");
      else requestFocus("otp");
    } catch (error) {
      if (isStale()) return;
      const next = authFailureFrom(error);
      if (next.kind === "badRequest" && origin === "email") {
        setErrors((current) => ({ ...current, email: "errorEmail" }));
        requestFocus("email");
        return;
      }
      const retryAfter = retryAfterOf(next);
      if (retryAfter) cooldown.start(retryAfter);
      setCodeNotice({ kind: "failure", failure: next });
      if (next.kind === "ssoRequired") {
        void discoverSchoolSSO(trimmedEmail);
        goToStep("email", "email");
        return;
      }
      requestFocus(origin === "email" ? "email" : "otp");
    } finally {
      if (!isStale()) setRequestingCode(false);
    }
  }

  function resendCode() {
    if (inactive || requestingCode || cooldown.remaining > 0) return;
    if (mode === "oidc") {
      cooldown.start(OTP_COOLDOWN_SECONDS);
      setCodeNotice({ kind: "legacy" });
      requestFocus("otp");
      return;
    }
    if (!isNative) return;
    void sendCode(challenge?.email ?? email.trim(), "code");
  }

  function openLegal(tab: SignInLegalTab, event: MouseEvent<HTMLElement>) {
    legalReturnFocusRef.current = event.currentTarget;
    setLegalTab(tab);
    setLegalOpen(true);
  }

  function acceptLegal() {
    setAcceptedTerms(true);
    clearError("terms");
    legalReturnFocusRef.current = termsRef.current;
  }

  function backToEmail() {
    setOtp("");
    clearError("otp");
    setFailure(null);
    goToStep("email", "email");
  }

  function backToCode() {
    setErrors({});
    setFailure(null);
    setSubmitted(false);
    goToStep("code", "otp");
  }

  async function finishSession() {
    setFailure(null);
    setSubmitting(true);
    try {
      await onAuthenticated();
    } catch {
      setFailure({ kind: "session" });
      setSubmitting(false);
    }
  }

  function handleCreateAccountFailure(next: AuthFailure) {
    concealPassword();
    switch (next.kind) {
      case "termsChanged":
        setAcceptedTerms(false);
        setTermsReconsent(true);
        setErrors({ terms: "errorTermsChanged" });
        onTermsChanged();
        requestFocus("terms");
        return;
      case "passwordPolicy":
        setPassword("");
        setErrors({ password: "errorPasswordPolicy" });
        requestFocus("password");
        return;
      case "badRequest":
      case "invalidCredentials":
        setOtp("");
        setErrors({});
        setFailure({ kind: "signUpFailed" });
        goToStep("code", "otp");
        return;
      case "ssoRequired":
        setPassword("");
        invalidateChallenge();
        setErrors({});
        setFailure(next);
        goToStep("email", "email");
        void discoverSchoolSSO(email.trim());
        return;
      default: {
        const retryAfter = retryAfterOf(next);
        if (retryAfter) submitLock.start(retryAfter);
        setFailure(next);
      }
    }
  }

  async function createAccount(challengeId: string, version: string) {
    setFailure(null);
    setSubmitting(true);
    try {
      await completeEmailSignup(
        {
          challenge_id: challengeId,
          code: otp.trim(),
          display_name: fullName.trim(),
          keep_signed_in: true,
          password,
          terms_version: version,
        },
        { baseUrl: getApiBaseUrl() },
      );
    } catch (error) {
      handleCreateAccountFailure(authFailureFrom(error));
      setSubmitting(false);
      return;
    }
    setPassword("");
    setOtp("");
    await finishSession();
  }

  function submitEmailStep() {
    const trimmedEmail = email.trim();
    const nextErrors: SignUpErrors = {};
    if (!EMAIL_PATTERN.test(trimmedEmail)) nextErrors.email = "errorEmail";
    if (!acceptedTerms) nextErrors.terms = "errorTerms";
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.terms) {
      requestFocus(nextErrors.email ? "email" : "terms");
      return;
    }
    setFailure(null);
    if (mode === "oidc") {
      if (cooldown.remaining === 0) cooldown.start(OTP_COOLDOWN_SECONDS);
      setCodeNotice({ kind: "legacy" });
      goToStep("code", "otp");
      return;
    }
    if (!isNative || requestingCode) return;
    if (challenge && !challengeExpired && challenge.email === trimmedEmail) {
      goToStep("code", "otp");
      return;
    }
    if (cooldown.remaining > 0) return;
    void sendCode(trimmedEmail, "email");
  }

  function codeStepError(): CopyKey | undefined {
    if (isNative && !challenge) return "errorCodeRequired";
    if (isNative && challengeExpired) return "errorCodeExpired";
    return OTP_PATTERN.test(otp.trim()) ? undefined : "errorOtp";
  }

  function submitCodeStep() {
    const otpError = codeStepError();
    if (otpError) {
      setErrors((current) => ({ ...current, otp: otpError }));
      requestFocus("otp");
      return;
    }
    clearError("otp");
    setFailure(null);
    goToStep("account", "fullName");
  }

  function submitAccountStep() {
    concealPassword();
    if (submitting || submitLock.remaining > 0) return;
    if (isNative && challengeExpired) {
      setErrors({ otp: "errorCodeExpired" });
      goToStep("code", "otp");
      return;
    }
    const nextErrors: SignUpErrors = {};
    if (!fullName.trim()) nextErrors.fullName = "errorFullName";
    if (Array.from(password).length < passwordMinLength) {
      nextErrors.password = "errorPassword";
    }
    if (!acceptedTerms) {
      nextErrors.terms =
        errors.terms === "errorTermsChanged"
          ? "errorTermsChanged"
          : "errorTerms";
    }
    setErrors(nextErrors);
    const firstInvalid = ACCOUNT_FIELD_ORDER.find((field) => nextErrors[field]);
    if (firstInvalid) {
      setSubmitted(false);
      requestFocus(firstInvalid);
      return;
    }

    if (mode === "oidc") {
      setPassword("");
      setOtp("");
      setSubmitted(true);
      return;
    }
    if (challenge && termsVersion) {
      void createAccount(challenge.id, termsVersion);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inactive) return;
    if (step === "email") submitEmailStep();
    else if (step === "code") submitCodeStep();
    else submitAccountStep();
  }

  function errorFor(field: SignUpField) {
    const key = errors[field];
    return key ? (
      <p className="sign-in-form__error" id={`${ids[field]}-error`}>
        {formatCopy(c[key], { min: passwordMinLength })}
      </p>
    ) : null;
  }

  function describedBy(field: SignUpField, ...extra: (string | undefined)[]) {
    const parts = [errors[field] ? `${ids[field]}-error` : "", ...extra];
    const value = parts.filter(Boolean).join(" ");
    return value || undefined;
  }

  function backButton(label: string, onClick: () => void) {
    return (
      <button
        aria-label={label}
        className="sign-in-form__back"
        onClick={onClick}
        title={label}
        type="button"
      >
        <ChevronLeft aria-hidden="true" focusable="false" size={22} />
      </button>
    );
  }

  function termsField() {
    return (
      <div className="sign-in-form__field sign-in-form__field--terms">
        <div className="sign-in-check sign-in-check--terms">
          <input
            aria-describedby={describedBy("terms")}
            aria-invalid={errors.terms ? true : undefined}
            aria-labelledby={ids.termsText}
            checked={acceptedTerms}
            id={ids.terms}
            name="terms"
            onChange={(event) => {
              setAcceptedTerms(event.target.checked);
              clearError("terms");
            }}
            ref={termsRef}
            type="checkbox"
          />
          <p className="sign-in-check__text" id={ids.termsText}>
            <label htmlFor={ids.terms}>{c.termsLead}</label>
            <button
              aria-haspopup="dialog"
              className="sign-in-check__accent sign-in-check__link"
              onClick={(event) => openLegal("agreement", event)}
              type="button"
            >
              {c.userAgreement}
            </button>
            {c.termsJoin}
            <button
              aria-haspopup="dialog"
              className="sign-in-check__accent sign-in-check__link"
              onClick={(event) => openLegal("privacy", event)}
              type="button"
            >
              {c.privacyPolicy}
            </button>
          </p>
        </div>
        {errorFor("terms")}
        {errors.terms === "errorTermsChanged" ? (
          <button
            aria-haspopup="dialog"
            className="sign-in-check__link sign-in-form__review-terms"
            onClick={(event) => openLegal("agreement", event)}
            type="button"
          >
            {c.reviewTerms}
          </button>
        ) : null}
      </div>
    );
  }

  const failureAlert = failure ? (
    <FormAlert failure={failure} onRetrySession={() => void finishSession()} />
  ) : null;
  const trimmedEmail = email.trim();
  const codeFailureText =
    codeNotice?.kind === "failure" ? failureText(c, codeNotice.failure) : null;

  function emailStep() {
    const reusableChallenge =
      challenge !== null &&
      !challengeExpired &&
      challenge.email === trimmedEmail;
    const locked = isNative && cooldown.remaining > 0 && !reusableChallenge;
    const ready = EMAIL_PATTERN.test(trimmedEmail) && acceptedTerms;
    const label = requestingCode
      ? c.sendingCode
      : locked
        ? formatCopy(c.signUpRetryIn, { seconds: cooldown.remaining })
        : c.signUpGetCode;
    return (
      <>
        <h2 className="sign-in-form__heading sign-in-form__heading--step sign-in-form__heading--email">
          {c.signUpEmailHeading}
        </h2>
        {mode === "unavailable" ? (
          <p className="sign-in-form__alert" role="status">
            {c.signUpUnavailable}
          </p>
        ) : null}

        <div className="sign-in-form__field">
          <input
            aria-describedby={describedBy(
              "email",
              codeFailureText ? ids.codeNotice : undefined,
            )}
            aria-invalid={errors.email ? true : undefined}
            aria-label={c.emailLabel}
            autoComplete="email"
            className="sign-in-input"
            id={ids.email}
            inputMode="email"
            maxLength={IDENTIFIER_MAX_LENGTH}
            name="email"
            onChange={(event) => {
              const value = event.target.value;
              setEmail(value);
              clearError("email");
              sso.reset();
              if (
                requestingCode ||
                (challenge && challenge.email !== value.trim())
              ) {
                invalidateChallenge();
              }
            }}
            placeholder={c.signUpEmailPlaceholder}
            ref={emailRef}
            spellCheck={false}
            type="email"
            value={email}
          />
          {errorFor("email")}
          <div aria-live="polite">
            {codeFailureText ? (
              <p
                className="sign-in-form__hint sign-in-form__hint--error"
                id={ids.codeNotice}
              >
                {codeFailureText}
              </p>
            ) : null}
          </div>
        </div>

        {termsField()}

        {failureAlert}
        <button
          aria-disabled={requestingCode || undefined}
          className={
            ready
              ? "sign-in-button sign-in-button--primary sign-in-form__signup-submit"
              : "sign-in-button sign-in-button--soft sign-in-form__signup-submit"
          }
          disabled={inactive || locked}
          type="submit"
        >
          {label}
        </button>
        <SchoolSSONotice sso={sso} />
      </>
    );
  }

  function codeStep() {
    const ready = OTP_PATTERN.test(otp.trim()) && !challengeExpired;
    const instructions =
      mode === "oidc"
        ? c.codeNotice
        : challenge
          ? formatCopy(c.signUpCodeSentTo, {
              email: challenge.email,
              minutes: Math.max(1, Math.ceil(challenge.expiresInSeconds / 60)),
            })
          : null;
    const notice =
      isNative && challengeExpired ? c.codeExpired : codeFailureText;
    const resendLabel = requestingCode
      ? c.sendingCode
      : cooldown.remaining > 0
        ? formatCopy(c.signUpResendIn, { seconds: cooldown.remaining })
        : c.resendCode;
    return (
      <>
        <h2 className="visually-hidden">{c.signUpCodeHeading}</h2>
        <div className="sign-in-form__step-header">
          {backButton(c.signUpBackToEmail, backToEmail)}
          {instructions ? (
            <p className="sign-in-form__instructions" id={ids.instructions}>
              {instructions}
            </p>
          ) : null}
        </div>
        {failureAlert}

        <div className="sign-in-form__field">
          <label className="sign-in-form__label" htmlFor={ids.otp}>
            {c.signUpOtpLabel}
          </label>
          <div className="sign-in-input-group">
            <input
              aria-describedby={describedBy(
                "otp",
                instructions ? ids.instructions : undefined,
                notice ? ids.codeNotice : undefined,
              )}
              aria-invalid={errors.otp ? true : undefined}
              autoComplete="one-time-code"
              className="sign-in-input sign-in-input--resend"
              id={ids.otp}
              inputMode="numeric"
              maxLength={6}
              name="otp"
              onChange={(event) => {
                setOtp(event.target.value);
                clearError("otp");
              }}
              placeholder={c.signUpOtpPlaceholder}
              ref={otpRef}
              spellCheck={false}
              type="text"
              value={otp}
            />
            <button
              aria-disabled={requestingCode || undefined}
              className="sign-in-input-group__action"
              disabled={inactive || (!requestingCode && cooldown.remaining > 0)}
              onClick={resendCode}
              type="button"
            >
              {resendLabel}
            </button>
          </div>
          {errorFor("otp")}
          <div aria-live="polite">
            {notice ? (
              <p
                className="sign-in-form__hint sign-in-form__hint--error"
                id={ids.codeNotice}
              >
                {notice}
              </p>
            ) : null}
          </div>
        </div>

        <button
          className={
            ready
              ? "sign-in-button sign-in-button--primary"
              : "sign-in-button sign-in-button--muted"
          }
          disabled={inactive}
          type="submit"
        >
          {c.signUpContinue}
        </button>
      </>
    );
  }

  function accountStep() {
    const createLabel = submitting
      ? c.creatingAccount
      : submitLock.remaining > 0
        ? formatCopy(c.submitWait, {
            label: c.createAccount,
            seconds: submitLock.remaining,
          })
        : c.createAccount;
    return (
      <>
        <div className="sign-in-form__step-header">
          {backButton(c.signUpBackToCode, backToCode)}
          <div className="sign-in-form__step-title">
            <h2 className="sign-in-form__heading sign-in-form__heading--step">
              {c.signUpAccountHeading}
            </h2>
            <p className="sign-in-form__subheading" translate="no">
              {trimmedEmail}
            </p>
          </div>
        </div>

        <div className="sign-in-form__field">
          <div className="sign-in-input-group">
            <User
              aria-hidden="true"
              className="sign-in-input-group__icon"
              focusable="false"
              size={18}
            />
            <input
              aria-describedby={describedBy("fullName")}
              aria-invalid={errors.fullName ? true : undefined}
              aria-label={c.fullNameLabel}
              autoComplete="name"
              className="sign-in-input sign-in-input--icon"
              id={ids.fullName}
              name="full-name"
              onChange={(event) => {
                setFullName(event.target.value);
                clearError("fullName");
              }}
              placeholder={c.fullNameLabel}
              ref={fullNameRef}
              type="text"
              value={fullName}
            />
          </div>
          {errorFor("fullName")}
        </div>

        <div className="sign-in-form__field">
          <div className="sign-in-input-group">
            <Lock
              aria-hidden="true"
              className="sign-in-input-group__icon"
              focusable="false"
              size={18}
            />
            <input
              aria-describedby={describedBy("password")}
              aria-invalid={errors.password ? true : undefined}
              aria-label={c.passwordLabel}
              autoComplete="new-password"
              className="sign-in-input sign-in-input--icon sign-in-input--toggle"
              id={ids.password}
              name="new-password"
              onChange={(event) => {
                setPassword(event.target.value);
                clearError("password");
              }}
              placeholder={c.signUpPasswordPlaceholder}
              ref={passwordRef}
              spellCheck={false}
              type={passwordVisible ? "text" : "password"}
              value={password}
            />
            <PasswordRevealButton
              controls={ids.password}
              onConceal={concealPassword}
              onReveal={() => setPasswordVisible(true)}
              visible={passwordVisible}
            />
          </div>
          {errorFor("password")}
        </div>

        {termsReconsent || !acceptedTerms ? termsField() : null}

        {failureAlert}
        <button
          aria-disabled={submitting || undefined}
          className="sign-in-button sign-in-button--primary"
          disabled={inactive || submitLock.remaining > 0}
          type="submit"
        >
          {createLabel}
        </button>
      </>
    );
  }

  return (
    <div className="sign-in-form sign-in-form--signup">
      <form
        aria-label={c.signUpHeading}
        className={`sign-in-form__stack sign-in-form__stack--signup sign-in-form__stack--${step}`}
        noValidate
        onSubmit={handleSubmit}
      >
        {step === "email"
          ? emailStep()
          : step === "code"
            ? codeStep()
            : accountStep()}
      </form>

      <SignInLegalDialog
        activeTab={legalTab}
        onAccept={acceptLegal}
        onOpenChange={setLegalOpen}
        onTabChange={setLegalTab}
        open={legalOpen}
        returnFocusRef={legalReturnFocusRef}
      />

      <div aria-live="polite" className="sign-in-form__notice-region">
        {submitted ? (
          <SecureSignInNotice
            description={c.signUpNotice}
            onSignIn={onSignIn}
            title={c.signUpNoticeTitle}
          />
        ) : null}
      </div>
    </div>
  );
}

type RecoverField = "email" | "otp" | "newPassword";
type RecoverErrors = Partial<Record<RecoverField, CopyKey>>;
const RECOVER_FIELD_ORDER: readonly RecoverField[] = [
  "email",
  "otp",
  "newPassword",
];

// RecoverPasswordForm điều phối hộp thoại đặt lại mật khẩu qua mã xác minh email và thu hồi các phiên cũ.
function RecoverPasswordForm({ onSignIn }: { onSignIn: () => void }) {
  const c = useSignInCopy();
  const ids = {
    email: useId(),
    otp: useId(),
    newPassword: useId(),
    codeNotice: useId(),
  };
  const emailRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [errors, setErrors] = useState<RecoverErrors>({});
  const [codeNoticeVisible, setCodeNoticeVisible] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const cooldown = useCodeCooldown();

  function focusField(field: RecoverField) {
    const fieldRefs = {
      email: emailRef,
      otp: otpRef,
      newPassword: newPasswordRef,
    };
    fieldRefs[field].current?.focus();
  }

  function clearError(field: RecoverField) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function handleGetCode() {
    if (!EMAIL_PATTERN.test(email.trim())) {
      setErrors((current) => ({ ...current, email: "errorEmail" }));
      focusField("email");
      return;
    }
    clearError("email");
    cooldown.start();
    setCodeNoticeVisible(true);
    focusField("otp");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: RecoverErrors = {};
    if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = "errorEmail";
    if (!OTP_PATTERN.test(otp.trim())) nextErrors.otp = "errorOtp";
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      nextErrors.newPassword = "errorPassword";
    }
    setErrors(nextErrors);

    const firstInvalid = RECOVER_FIELD_ORDER.find((field) => nextErrors[field]);
    if (firstInvalid) {
      setSubmitted(false);
      focusField(firstInvalid);
      return;
    }

    setNewPassword("");
    setOtp("");
    setSubmitted(true);
  }

  function errorFor(field: RecoverField) {
    const key = errors[field];
    return key ? (
      <p className="sign-in-form__error" id={`${ids[field]}-error`}>
        {formatCopy(c[key], { min: MIN_PASSWORD_LENGTH })}
      </p>
    ) : null;
  }

  function describedBy(field: RecoverField, extra?: string) {
    const parts = [errors[field] ? `${ids[field]}-error` : "", extra ?? ""];
    const value = parts.filter(Boolean).join(" ");
    return value || undefined;
  }

  const codeButtonLabel =
    cooldown.remaining > 0
      ? formatCopy(c.codeCountdown, { seconds: cooldown.remaining })
      : cooldown.hasRequested
        ? c.resendCode
        : c.getCode;

  return (
    <>
      <DialogTitle className="sign-in-recover__title">
        {c.recoverTitle}
      </DialogTitle>
      <DialogDescription className="sign-in-recover__subtitle">
        {c.recoverSubtitle}
      </DialogDescription>

      <form
        className="sign-in-recover__form"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="sign-in-form__field">
          <label className="sign-in-recover__label" htmlFor={ids.email}>
            {c.emailLabel}
          </label>
          <input
            aria-describedby={describedBy(
              "email",
              codeNoticeVisible ? ids.codeNotice : undefined,
            )}
            aria-invalid={errors.email ? true : undefined}
            autoComplete="email"
            className="sign-in-input sign-in-input--dialog"
            id={ids.email}
            inputMode="email"
            name="recovery-email"
            onChange={(event) => {
              setEmail(event.target.value);
              clearError("email");
            }}
            placeholder={c.recoverEmailPlaceholder}
            ref={emailRef}
            spellCheck={false}
            type="email"
            value={email}
          />
          {errorFor("email")}
        </div>

        <div className="sign-in-form__field">
          <label className="sign-in-recover__label" htmlFor={ids.otp}>
            {c.recoverOtpLabel}
          </label>
          <div className="sign-in-recover__code-row">
            <input
              aria-describedby={describedBy("otp")}
              aria-invalid={errors.otp ? true : undefined}
              autoComplete="one-time-code"
              className="sign-in-input sign-in-input--dialog sign-in-input--otp"
              id={ids.otp}
              inputMode="numeric"
              maxLength={6}
              name="recovery-otp"
              onChange={(event) => {
                setOtp(event.target.value);
                clearError("otp");
              }}
              placeholder={c.recoverOtpPlaceholder}
              ref={otpRef}
              type="text"
              value={otp}
            />
            <button
              className="sign-in-button sign-in-button--dialog-code"
              disabled={cooldown.remaining > 0}
              onClick={handleGetCode}
              type="button"
            >
              {codeButtonLabel}
            </button>
          </div>
          {errorFor("otp")}
          <div aria-live="polite">
            {codeNoticeVisible ? (
              <p className="sign-in-form__hint" id={ids.codeNotice}>
                {c.codeNotice}
              </p>
            ) : null}
          </div>
        </div>

        <div className="sign-in-form__field">
          <label className="sign-in-recover__label" htmlFor={ids.newPassword}>
            {c.newPasswordLabel}
          </label>
          <input
            aria-describedby={describedBy("newPassword")}
            aria-invalid={errors.newPassword ? true : undefined}
            autoComplete="new-password"
            className="sign-in-input sign-in-input--dialog"
            id={ids.newPassword}
            name="recovery-new-password"
            onChange={(event) => {
              setNewPassword(event.target.value);
              clearError("newPassword");
            }}
            placeholder={c.newPasswordPlaceholder}
            ref={newPasswordRef}
            type="password"
            value={newPassword}
          />
          {errorFor("newPassword")}
        </div>

        <button
          className="sign-in-button sign-in-button--primary sign-in-recover__submit"
          type="submit"
        >
          {c.resetPassword}
        </button>
      </form>

      <div aria-live="polite" className="sign-in-form__notice-region">
        {submitted ? (
          <SecureSignInNotice
            description={c.recoverNotice}
            onSignIn={onSignIn}
            title={c.recoverNoticeTitle}
          />
        ) : null}
      </div>

      <DialogClose asChild>
        <button className="sign-in-recover__back" type="button">
          {c.getBack}
        </button>
      </DialogClose>
    </>
  );
}

interface NativeRecoverPasswordFormProps {
  onAuthenticated: (options?: NativeSignInOptions) => Promise<void>;
  onPasswordReset: () => Promise<void>;
  passkeysEnabled: boolean;
  passwordMinLength: number;
  schoolSSO?: SchoolSSOOptions;
  transactionOwnerRef: TransactionOwnerRef;
}

function NativeRecoverPasswordForm({
  onAuthenticated,
  onPasswordReset,
  passkeysEnabled,
  passwordMinLength,
  schoolSSO,
  transactionOwnerRef,
}: NativeRecoverPasswordFormProps) {
  const c = useSignInCopy();
  const ids = {
    email: useId(),
    otp: useId(),
    newPassword: useId(),
    codeNotice: useId(),
  };
  const emailRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [errors, setErrors] = useState<RecoverErrors>({});
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const code = useEmailChallenge(startPasswordRecovery, transactionOwnerRef);
  const lock = useCountdown();
  const sso = useSchoolSSO(schoolSSO);
  const discoverSchoolSSO = sso.discover;
  const [mfa, setMfa] = useState<{
    id: number;
    methods: readonly MFAMethod[];
  } | null>(null);

  function leaveMfa(notice: AuthFailure | null) {
    setMfa(null);
    code.invalidate();
    setOtp("");
    setFailure(notice);
  }

  function focusField(field: RecoverField) {
    const fieldRefs = {
      email: emailRef,
      otp: otpRef,
      newPassword: newPasswordRef,
    };
    fieldRefs[field].current?.focus();
  }

  function clearError(field: RecoverField) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function sendCode(trimmedEmail: string) {
    const outcome = await code.request(trimmedEmail);
    if (outcome === "sent") {
      clearError("otp");
      focusField("otp");
    } else if (outcome === "invalidEmail") {
      setErrors((current) => ({ ...current, email: "errorEmail" }));
      focusField("email");
    } else if (outcome === "failed" || outcome === "ssoRequired") {
      focusField("email");
      if (outcome === "ssoRequired") void discoverSchoolSSO(trimmedEmail);
    }
  }

  function handleGetCode() {
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setErrors((current) => ({ ...current, email: "errorEmail" }));
      focusField("email");
      return;
    }
    clearError("email");
    if (code.requesting || code.cooldownRemaining > 0) return;
    void sendCode(trimmedEmail);
  }

  async function resetPassword(challengeId: string) {
    setFailure(null);
    setSubmitting(true);
    let result: PasswordRecoveryResponse;
    try {
      result = await completePasswordRecovery(
        {
          challenge_id: challengeId,
          code: otp.trim(),
          new_password: newPassword,
        },
        { baseUrl: getApiBaseUrl() },
      );
    } catch (error) {
      const next = authFailureFrom(error);
      switch (next.kind) {
        case "passwordPolicy":
          setNewPassword("");
          setErrors({ newPassword: "errorPasswordPolicy" });
          focusField("newPassword");
          break;
        case "badRequest":
        case "invalidCredentials":
          setOtp("");
          setFailure({ kind: "codeInvalid" });
          focusField("otp");
          break;
        default: {
          const retryAfter = retryAfterOf(next);
          if (retryAfter) lock.start(retryAfter);
          setFailure(next);
          if (next.kind === "ssoRequired") {
            setNewPassword("");
            void discoverSchoolSSO(email.trim());
          }
        }
      }
      setSubmitting(false);
      return;
    }

    setOtp("");
    setNewPassword("");
    setSubmitting(false);
    if (result.status === "mfa_required") {
      if (result.methods.length === 0) {
        setFailure({ kind: "mfaRequired" });
        return;
      }
      setMfa({ id: Date.now(), methods: result.methods });
      return;
    }
    await onPasswordReset();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || lock.remaining > 0) return;
    const nextErrors: RecoverErrors = {};
    if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = "errorEmail";
    const otpError = codeErrorFor(code, otp);
    if (otpError) nextErrors.otp = otpError;
    if (Array.from(newPassword).length < passwordMinLength) {
      nextErrors.newPassword = "errorPassword";
    }
    setErrors(nextErrors);

    const firstInvalid = RECOVER_FIELD_ORDER.find((field) => nextErrors[field]);
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }
    if (code.challenge) void resetPassword(code.challenge.id);
  }

  function errorFor(field: RecoverField) {
    const key = errors[field];
    return key ? (
      <p className="sign-in-form__error" id={`${ids[field]}-error`}>
        {formatCopy(c[key], { min: passwordMinLength })}
      </p>
    ) : null;
  }

  function describedBy(field: RecoverField, extra?: string) {
    const parts = [errors[field] ? `${ids[field]}-error` : "", extra ?? ""];
    const value = parts.filter(Boolean).join(" ");
    return value || undefined;
  }

  if (mfa) {
    return (
      <SignInMfaStep
        key={mfa.id}
        methods={mfa.methods}
        onAuthenticated={onAuthenticated}
        onCancel={() => leaveMfa(null)}
        onExpired={() => leaveMfa({ kind: "mfaRecoveryExpired" })}
        onPasswordReset={onPasswordReset}
        onSsoRequired={() => {
          leaveMfa({ kind: "ssoRequired" });
          void discoverSchoolSSO(email.trim());
        }}
        passkeysEnabled={passkeysEnabled}
        purpose="recovery"
        variant="dialog"
      />
    );
  }

  const codeNotice = challengeNoticeView(c, code);
  const submitLabel = submitting
    ? c.resettingPassword
    : lock.remaining > 0
      ? formatCopy(c.submitWait, {
          label: c.resetPassword,
          seconds: lock.remaining,
        })
      : c.resetPassword;

  return (
    <>
      <DialogTitle className="sign-in-recover__title">
        {c.recoverTitle}
      </DialogTitle>
      <DialogDescription className="sign-in-recover__subtitle">
        {c.recoverSubtitleNative}
      </DialogDescription>

      <form
        className="sign-in-recover__form"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="sign-in-form__field">
          <label className="sign-in-recover__label" htmlFor={ids.email}>
            {c.emailLabel}
          </label>
          <input
            aria-describedby={describedBy(
              "email",
              codeNotice ? ids.codeNotice : undefined,
            )}
            aria-invalid={errors.email ? true : undefined}
            autoComplete="email"
            className="sign-in-input sign-in-input--dialog"
            id={ids.email}
            inputMode="email"
            maxLength={IDENTIFIER_MAX_LENGTH}
            name="recovery-email"
            onChange={(event) => {
              setEmail(event.target.value);
              clearError("email");
              sso.reset();
              if (code.challenge || code.requesting) {
                code.invalidate();
                setOtp("");
              }
            }}
            placeholder={c.recoverEmailPlaceholder}
            ref={emailRef}
            spellCheck={false}
            type="email"
            value={email}
          />
          {errorFor("email")}
        </div>

        <div className="sign-in-form__field">
          <label className="sign-in-recover__label" htmlFor={ids.otp}>
            {c.recoverOtpLabel}
          </label>
          <div className="sign-in-recover__code-row">
            <input
              aria-describedby={describedBy("otp")}
              aria-invalid={errors.otp ? true : undefined}
              autoComplete="one-time-code"
              className="sign-in-input sign-in-input--dialog sign-in-input--otp"
              id={ids.otp}
              inputMode="numeric"
              maxLength={6}
              name="recovery-otp"
              onChange={(event) => {
                setOtp(event.target.value);
                clearError("otp");
              }}
              placeholder={c.recoverOtpPlaceholder}
              ref={otpRef}
              type="text"
              value={otp}
            />
            <button
              aria-disabled={code.requesting || undefined}
              className="sign-in-button sign-in-button--dialog-code"
              disabled={code.cooldownRemaining > 0}
              onClick={handleGetCode}
              type="button"
            >
              {challengeButtonLabel(c, code)}
            </button>
          </div>
          {errorFor("otp")}
          <div aria-live="polite">
            {codeNotice ? (
              <p
                className={
                  codeNotice.error
                    ? "sign-in-form__hint sign-in-form__hint--error"
                    : "sign-in-form__hint"
                }
                id={ids.codeNotice}
              >
                {codeNotice.text}
              </p>
            ) : null}
          </div>
        </div>

        <div className="sign-in-form__field">
          <label className="sign-in-recover__label" htmlFor={ids.newPassword}>
            {c.newPasswordLabel}
          </label>
          <input
            aria-describedby={describedBy("newPassword")}
            aria-invalid={errors.newPassword ? true : undefined}
            autoComplete="new-password"
            className="sign-in-input sign-in-input--dialog"
            id={ids.newPassword}
            name="recovery-new-password"
            onChange={(event) => {
              setNewPassword(event.target.value);
              clearError("newPassword");
            }}
            placeholder={c.newPasswordPlaceholder}
            ref={newPasswordRef}
            type="password"
            value={newPassword}
          />
          {errorFor("newPassword")}
        </div>

        {failure ? <FormAlert failure={failure} /> : null}
        <SchoolSSONotice sso={sso} />
        <button
          aria-disabled={submitting || undefined}
          className="sign-in-button sign-in-button--primary sign-in-recover__submit"
          disabled={lock.remaining > 0}
          type="submit"
        >
          {submitLabel}
        </button>
      </form>

      <DialogClose asChild>
        <button className="sign-in-recover__back" type="button">
          {c.getBack}
        </button>
      </DialogClose>
    </>
  );
}

interface SecureSignInNoticeProps {
  description: string;
  onSignIn: () => void;
  title: string;
}

function SecureSignInNotice({
  description,
  onSignIn,
  title,
}: SecureSignInNoticeProps) {
  const c = useSignInCopy();
  return (
    <div className="sign-in-notice">
      <p className="sign-in-notice__title">{title}</p>
      <p className="sign-in-notice__description">{description}</p>
      <button
        className="sign-in-button sign-in-button--outline"
        onClick={onSignIn}
        type="button"
      >
        {c.continueSecure}
      </button>
    </div>
  );
}
