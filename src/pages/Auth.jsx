import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CheckCircle2, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import RoleSelection from '../components/RoleSelection';
import {
  authorizeLoginOtpSend,
  normalizeRole,
  registerAccount,
  resendOtp,
  resendSignupOtp,
  resendStaffSignupOtp,
  resendStaffLoginOtp,
  signIn,
  verifyOtp,
  verifySignupOtp,
  verifyStaffSignupOtp,
  verifyStaffLoginOtp,
} from '../services/auth';
import {
  destroyMsg91Widget,
  initializeMsg91Widget,
  retryMsg91Otp,
  sendMsg91Otp,
  verifyMsg91Otp,
} from '../services/msg91Widget';
import { getDepartments, getSpecializations } from '../services/catalog';
import '../styles/auth.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[\d\s().-]{7,20}$/;
const MAX_DATE_OF_BIRTH = new Date().toISOString().slice(0, 10);

function createLoginAttemptKey() {
  if (window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const randomPart = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return randomPart.slice(0, 43).padEnd(43, '0');
}
const DASHBOARDS = {
  doctor: '/doctor/dashboard',
  receptionist: '/receptionist/dashboard',
  patient: '/patient/dashboard',
};

const signupFields = {
  doctor: [
    { name: 'registrationNumber', label: 'Medical Registration Number', placeholder: 'e.g. MCI-123456', type: 'text' },
    { name: 'specialization', label: 'Specialization', placeholder: 'Select specialization', type: 'select' },
    { name: 'qualifications', label: 'Qualifications', placeholder: 'e.g. MBBS, MD', type: 'text' },
    { name: 'experience', label: 'Years of Experience', placeholder: 'e.g. 5', type: 'number' },
    { name: 'hospital', label: 'Hospital / Clinic Name', placeholder: 'Your hospital or clinic', type: 'text' },
  ],
  receptionist: [
    { name: 'employeeId', label: 'Employee ID', placeholder: 'Your employee ID', type: 'text' },
    { name: 'department', label: 'Department', placeholder: 'Select department', type: 'select' },
    { name: 'hospital', label: 'Hospital / Branch Name', placeholder: 'Your hospital or branch', type: 'text' },
    { name: 'shiftTiming', label: 'Shift Timing', placeholder: 'Select shift', type: 'select', options: ['Morning', 'Afternoon', 'Night', 'Rotating'] },
  ],
  patient: [],
};

function AuthLayout({ children, variant }) {
  return (
    <main className={`auth-page ${variant}`}>
      <section className="auth-panel">
        <div className="auth-content">
          <Link className="brand auth-brand" to="/" aria-label="DocCare home">
            <span className="brand-mark"><CalendarDays size={21} /></span>
            <span>Doc<span>Care</span></span>
          </Link>
          {children}
        </div>
      </section>
      <aside className="auth-visual">
        <img src="/images/doctor-clinical.jpg" alt="Healthcare professionals working together" />
        <div className="auth-visual-copy">
          <span className="auth-visual-mark"><CheckCircle2 size={18} /></span>
          <h2>Care that fits your life</h2>
          <p>Find trusted specialists and manage your care with DocCare.</p>
        </div>
      </aside>
    </main>
  );
}

function Field({ name, label, value, onChange, error, type = 'text', placeholder, autoComplete, ...inputProps }) {
  const id = `auth-${name}`;
  const errorId = `${id}-error`;
  return (
    <label className="form-field auth-field" htmlFor={id}>
      <span>{label}</span>
      <input
        className="auth-control"
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error && <small className="error" id={errorId}>{error}</small>}
    </label>
  );
}

function PasswordField({ name, label, value, onChange, error, visible, onToggle, autoComplete, hint }) {
  const id = `auth-${name}`;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  return (
    <label className="form-field auth-field" htmlFor={id}>
      <span>{label}</span>
      <span className="auth-password-wrap">
        <LockKeyhole size={17} aria-hidden="true" />
        <input
          className="auth-control"
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={[error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined}
        />
        <button className="password-toggle" type="button" onClick={onToggle} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
      {hint && <small className="field-hint" id={hintId}>{hint}</small>}
      {error && <small className="error" id={errorId}>{error}</small>}
    </label>
  );
}

function SelectField({ name, label, value, onChange, error, options }) {
  const id = `auth-${name}`;
  const errorId = `${id}-error`;
  return (
    <label className="form-field auth-field" htmlFor={id}>
      <span>{label}</span>
      <select
        className="auth-control auth-select"
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      >
        <option value="">Select an option</option>
        {options.map(option => {
          const label = typeof option === 'string' ? option : option.name;
          const optionValue = typeof option === 'string' ? option : option.id || option.name;
          return <option key={optionValue} value={optionValue}>{label}</option>;
        })}
      </select>
      {error && <small className="error" id={errorId}>{error}</small>}
    </label>
  );
}

function updateForm(setForm, setErrors, name, value) {
  setForm(current => ({ ...current, [name]: value }));
  setErrors(current => ({ ...current, [name]: undefined }));
}

function classifyMsg91Error(error, action = 'sign in') {
  const message = typeof error?.message === 'string'
    ? error.message
    : typeof error?.data?.message === 'string'
      ? error.data.message
      : '';
  const normalized = message.toLowerCase();
  const code = Number(error?.code ?? error?.data?.code);

  if (normalized.includes('expired')) {
    return {
      code: 'OTP_EXPIRED',
      message: action === 'sign up'
        ? 'This verification code has expired. Restart registration to request a new code.'
        : 'This verification code has expired. Sign in again to request a new code.',
    };
  }
  if (normalized.includes('invalid otp') || code === 705) {
    return { code: 'OTP_INVALID', message: 'That code is not valid. Check it and try again.' };
  }
  if (normalized.includes('retry count exceeded') || normalized.includes('retry limit')) {
    return { code: 'OTP_RESEND_LIMIT', message: 'The resend limit has been reached. Continue with the current code or sign in again.' };
  }
  if (normalized.includes('limit exceeded') || code === 704) {
    return { code: 'OTP_ATTEMPTS_EXCEEDED', message: 'The verification attempt limit has been reached. Sign in again to continue.' };
  }
  return { code: 'OTP_PROVIDER_ERROR', message: 'MSG91 could not complete OTP verification. Please try again.' };
}

function AdminNotice({ role }) {
  const isDoctor = role === 'doctor';
  return (
    <div className="auth-notice info" role="status">
      <ShieldCheck size={14} aria-hidden="true" />
      <span style={{ marginLeft: 6 }}>
        <strong>{isDoctor ? 'Admin Verification Required' : 'Admin Approval Required'}</strong>{' '}
        {isDoctor
          ? 'Your Doctor account will be submitted for administrative verification after registration. Our Admin team must review and approve your professional details before you can access your Doctor Dashboard.'
          : 'Your Receptionist account will be submitted for administrative review after registration. You can access your Receptionist Dashboard only after the Admin team approves your account.'}
      </span>
    </div>
  );
}

function validateSignup(role, form) {
  const errors = {};
  const required = ['fullName', 'email', 'mobile', 'password', 'confirmPassword'];
  if (role === 'patient') required.push('dateOfBirth', 'gender');
  else required.push(...signupFields[role].map(field => field.name));

  required.forEach(name => {
    if (!String(form[name] ?? '').trim()) errors[name] = 'This field is required.';
  });
  if (form.fullName && form.fullName.trim().length < 2) errors.fullName = 'Enter your full name.';
  if (form.email && !EMAIL_PATTERN.test(form.email.trim())) errors.email = 'Enter a valid email address.';
  if (form.mobile && !isMobileNumber(form.mobile.trim())) errors.mobile = 'Enter a valid mobile number.';
  if (form.password && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/.test(form.password)) {
    errors.password = 'Use 8+ characters with uppercase, lowercase, a number, and a symbol.';
  }
  if (form.confirmPassword && form.password !== form.confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  if (role === 'patient' && form.dateOfBirth && form.dateOfBirth > new Date().toISOString().slice(0, 10)) {
    errors.dateOfBirth = 'Date of birth cannot be in the future.';
  }
  if (role === 'doctor' && form.experience && (Number(form.experience) < 0 || Number(form.experience) > 70)) {
    errors.experience = 'Enter a value between 0 and 70 years.';
  }
  if (!form.termsAccepted) errors.termsAccepted = 'Please accept the Terms and Conditions to continue.';
  return errors;
}

export function Signup() {
  const [role, setRole] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otp, setOtp] = useState('');
  const [otpStatus, setOtpStatus] = useState('idle');
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [resendRemaining, setResendRemaining] = useState(0);
  const [specializations, setSpecializations] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [catalogError, setCatalogError] = useState('');
  const [catalogReady, setCatalogReady] = useState(false);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const signupRequestLockRef = useRef(false);
  const signupResendLockRef = useRef(false);
  const signupVerificationLockRef = useRef(false);
  const signupCompletionLockRef = useRef(false);
  const signupInitialSendRef = useRef(null);
  const signupResendAvailableAtRef = useRef(0);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    Promise.all([getSpecializations(), getDepartments()])
      .then(([specializationItems, departmentItems]) => {
        if (!active) return;
        setSpecializations(specializationItems);
        setDepartments(departmentItems);
        setCatalogReady(true);
      })
      .catch(error => {
        if (!active) return;
        setCatalogError(error.message || 'Registration options could not be loaded. Please try again.');
      });
    return () => { active = false; };
  }, [catalogRetry]);

  const finalizePatientSignup = useCallback(async verification => {
    if (signupCompletionLockRef.current) return;
    signupCompletionLockRef.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      const response = await verifySignupOtp(verification);
      if (response.success !== true) throw new Error('Patient registration could not be completed.');
      navigate('/signin', { replace: true, state: { signupSuccess: true } });
    } catch (error) {
      setOtpStatus(verification.testOtp ? 'sent' : 'error');
      setNotice({ type: 'error', message: error.message });
    } finally {
      signupCompletionLockRef.current = false;
      signupVerificationLockRef.current = false;
      setSubmitting(false);
    }
  }, [navigate]);

  const completePatientSignup = useCallback(async (providerResponse, challengeId) => {
    if (signupCompletionLockRef.current) return;
    const providerToken = providerResponse?.type === 'success' && typeof providerResponse.message === 'string'
      ? providerResponse.message
      : null;
    if (!providerToken) {
      signupVerificationLockRef.current = false;
      setSubmitting(false);
      setOtpStatus('error');
      setNotice({ type: 'error', message: 'MSG91 did not return a valid verification token.' });
      return;
    }
    try {
      await finalizePatientSignup({ challengeId, accessToken: providerToken });
    } finally {
      signupVerificationLockRef.current = false;
    }
  }, [finalizePatientSignup]);

  const finalizeStaffSignup = useCallback(async verification => {
    if (signupCompletionLockRef.current) return;
    signupCompletionLockRef.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      const response = await verifyStaffSignupOtp(verification);
      if (response.success !== true) throw new Error('Staff registration could not be completed.');
      setNotice({
        type: 'success',
        message: 'Your account has been created successfully. It is awaiting Admin approval before you can access your dashboard.',
      });
      setOtpChallenge(null);
      setOtp('');
    } catch (error) {
      setOtpStatus(verification.testOtp ? 'sent' : 'error');
      setNotice({ type: 'error', message: error.message });
    } finally {
      signupCompletionLockRef.current = false;
      signupVerificationLockRef.current = false;
      setSubmitting(false);
    }
  }, []);

  const completeStaffSignup = useCallback(async (providerResponse, challengeId) => {
    if (signupCompletionLockRef.current) return;
    const providerToken = providerResponse?.type === 'success' && typeof providerResponse.message === 'string'
      ? providerResponse.message
      : null;
    if (!providerToken) {
      signupVerificationLockRef.current = false;
      setSubmitting(false);
      setOtpStatus('error');
      setNotice({ type: 'error', message: 'MSG91 did not return a valid verification token.' });
      return;
    }
    try {
      await finalizeStaffSignup({ challengeId, accessToken: providerToken });
    } finally {
      signupVerificationLockRef.current = false;
    }
  }, [finalizeStaffSignup]);

  useEffect(() => {
    if (!otpChallenge || secondsRemaining <= 0) return undefined;
    const timer = window.setTimeout(() => setSecondsRemaining(seconds => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [otpChallenge, secondsRemaining]);

  useEffect(() => {
    if (!otpChallenge || resendRemaining <= 0) return undefined;
    const timer = window.setTimeout(() => setResendRemaining(seconds => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [otpChallenge, resendRemaining]);

  useEffect(() => {
    if (!otpChallenge || otpChallenge.otpMode === 'development-test') return undefined;

    let active = true;
    let widgetInstanceId;
    let otpSent = false;
    const onWidgetFailure = error => {
      if (!active) return;
      const failure = classifyMsg91Error(error, 'sign up');
      setOtpStatus(otpSent && ['OTP_INVALID', 'OTP_RESEND_LIMIT', 'OTP_PROVIDER_ERROR'].includes(failure.code)
        ? 'sent'
        : 'error');
      signupVerificationLockRef.current = false;
      setSubmitting(false);
      setNotice({ type: 'error', message: failure.message });
    };

    queueMicrotask(() => {
      if (!active || signupInitialSendRef.current === otpChallenge.id) return;
      signupInitialSendRef.current = otpChallenge.id;
      initializeMsg91Widget({
        ...otpChallenge.widget,
        success: data => {
          if (active) void (role === 'patient' ? completePatientSignup(data, otpChallenge.id) : completeStaffSignup(data, otpChallenge.id));
        },
        failure: onWidgetFailure,
      }).then(instanceId => {
        widgetInstanceId = instanceId;
        if (!active) {
          destroyMsg91Widget(instanceId);
          return;
        }
        return sendMsg91Otp(
          otpChallenge.widget.identifier,
          () => {
            if (!active) return;
            otpSent = true;
            setOtpStatus('sent');
            setNotice({ type: 'success', message: 'A verification code was sent to your mobile number.' });
          },
          onWidgetFailure,
        );
      }).catch(error => {
        if (active) onWidgetFailure(error);
      });
    });

    return () => {
      active = false;
      destroyMsg91Widget(widgetInstanceId);
    };
  }, [otpChallenge, completePatientSignup]);

  const changeRole = nextRole => {
    setRole(nextRole);
    setForm({});
    setErrors({});
    setNotice(null);
  };
  const handleChange = event => updateForm(setForm, setErrors, event.target.name, event.target.value);
  const handleSubmit = async event => {
    event.preventDefault();
    if (submitting || signupRequestLockRef.current || !role) return;
    const nextErrors = validateSignup(role, form);
    setErrors(nextErrors);
    setNotice(null);
    if (Object.keys(nextErrors).length) return;

    signupRequestLockRef.current = true;
    setSubmitting(true);
    try {
      const registrationData = { ...form, role };
      delete registrationData.confirmPassword;
      const response = await registerAccount(registrationData);
      if (response.success === false) throw new Error(response.message || 'Registration was not accepted.');
      if (role === 'patient' || role === 'doctor' || role === 'receptionist') {
        const isDevelopmentTestMode = response.otpMode === 'development-test';
        if (response.requiresOtp !== true || !response.challengeId) {
          throw new Error('The authentication service did not return a registration verification challenge.');
        }
        setOtpChallenge({
          id: response.challengeId,
          otpMode: response.otpMode,
          ...(response.widget ? { widget: response.widget } : {}),
        });
        setOtpStatus(isDevelopmentTestMode ? 'sent' : 'sending');
        setSecondsRemaining(timerSeconds(response.expiresInSeconds, 300));
        const resendDelay = timerSeconds(response.resendAfterSeconds, 30, true);
        signupResendAvailableAtRef.current = Date.now() + resendDelay * 1000;
        setResendRemaining(resendDelay);
        setOtp('');
        setNotice({
          type: 'info',
          message: isDevelopmentTestMode
            ? 'Development test OTP mode is active for this designated test account.'
            : 'Preparing secure OTP verification…',
        });
        return;
      }
      setNotice({
        type: 'success',
        message: role === 'doctor'
          ? 'Your Doctor registration has been submitted successfully. Your account is awaiting Admin verification. You will be able to access your Doctor Dashboard after approval.'
          : 'Your Receptionist registration has been submitted successfully. Your account is awaiting Admin approval. You will be able to access your Receptionist Dashboard after approval.',
      });
    } catch (error) {
      setNotice({ type: 'error', message: error.message });
    } finally {
      setSubmitting(false);
      signupRequestLockRef.current = false;
    }
  };
  const handleVerifySignupOtp = async event => {
    event.preventDefault();
    if (submitting || signupVerificationLockRef.current || !otpChallenge) return;
    if (secondsRemaining <= 0) {
      setNotice({ type: 'error', message: 'This OTP has expired. Restart registration to request a new code.' });
      return;
    }
    if (!/^\d{4}$/.test(otp)) {
      setErrors({ otp: 'Enter the four-digit verification code.' });
      return;
    }
    if (otpStatus !== 'sent') {
      setNotice({ type: 'error', message: 'Wait until MSG91 has sent the verification code before continuing.' });
      return;
    }
    setErrors({});
    if (otpChallenge.otpMode === 'development-test') {
      if (role === 'patient') {
        await finalizePatientSignup({ challengeId: otpChallenge.id, testOtp: otp });
      } else {
        await finalizeStaffSignup({ challengeId: otpChallenge.id, testOtp: otp });
      }
      return;
    }
    signupVerificationLockRef.current = true;
    setSubmitting(true);
    try {
      await verifyMsg91Otp(otp);
    } catch (error) {
      signupVerificationLockRef.current = false;
      setSubmitting(false);
      const failure = classifyMsg91Error(error, 'sign up');
      setNotice({ type: 'error', message: failure.message });
      setOtpStatus(failure.code === 'OTP_INVALID' ? 'sent' : 'error');
    }
  };
  const handleResendSignupOtp = async () => {
    if (submitting
      || signupResendLockRef.current
      || !otpChallenge
      || resendRemaining > 0
      || Date.now() < signupResendAvailableAtRef.current) return;
    signupResendLockRef.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      const response = await (role === 'patient'
        ? resendSignupOtp({ challengeId: otpChallenge.id })
        : resendStaffSignupOtp({ challengeId: otpChallenge.id, purpose: 'staff-signup' }));
      if (response.success === false) throw new Error(response.message || 'A new verification code could not be sent.');
      setSecondsRemaining(timerSeconds(response.expiresInSeconds, 300));
      const resendDelay = timerSeconds(response.resendAfterSeconds, 30, true);
      signupResendAvailableAtRef.current = Date.now() + resendDelay * 1000;
      setResendRemaining(resendDelay);
      setErrors({});
      setOtpStatus('sending');
      await retryMsg91Otp(
        () => {
          setOtpStatus('sent');
          setOtp('');
          setNotice({ type: 'success', message: 'A new verification code was requested.' });
        },
        error => {
          const failure = classifyMsg91Error(error, 'sign up');
          setOtpStatus(['OTP_RESEND_LIMIT', 'OTP_PROVIDER_ERROR'].includes(failure.code) ? 'sent' : 'error');
          setNotice({ type: 'error', message: failure.message });
        },
      );
    } catch (error) {
      setNotice({ type: 'error', message: error.message });
    } finally {
      setSubmitting(false);
      signupResendLockRef.current = false;
    }
  };

  return (
    <AuthLayout variant="auth-signup">
      <header className="auth-heading">
        <span className="eyebrow">Get started with DocCare</span>
        <h1>Create Your Account</h1>
        <p>Join DocCare and access healthcare services.</p>
      </header>
      <div className="auth-role-block">
        <p className="auth-section-label">I am joining as a</p>
        <RoleSelection selectedRole={role} onSelect={changeRole} />
      </div>

      {role && (otpChallenge ? (
        <form className="auth-form otp-form" onSubmit={handleVerifySignupOtp} noValidate>
          <button type="button" className="otp-back" disabled={submitting} onClick={() => { setOtpChallenge(null); setOtp(''); setOtpStatus('idle'); setNotice(null); }}>
            <ArrowLeft size={16} /> Back to registration
          </button>
          <div className="auth-form-heading">
            <h2>Verify your mobile number</h2>
            <span>{otpChallenge.otpMode === 'development-test' ? 'Development test OTP mode' : 'Patient signup verification'}</span>
          </div>
          <p className="otp-description">
            {otpChallenge.otpMode === 'development-test'
              ? 'Enter the server-configured test code. This mode is limited to the designated development account.'
              : 'Enter the four-digit verification code sent to your mobile number to complete registration.'}
          </p>
          <label className="form-field auth-field" htmlFor="signup-otp">
            <span>4-digit code</span>
            <input
              className="auth-control otp-input"
              id="signup-otp"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={4}
              pattern="[0-9]{4}"
              required
              value={otp}
              onChange={event => { setOtp(event.target.value.replace(/\D/g, '').slice(0, 4)); setErrors({}); }}
              aria-invalid={Boolean(errors.otp)}
              aria-describedby={errors.otp ? 'signup-otp-error' : undefined}
            />
            {errors.otp && <small className="error" id="signup-otp-error">{errors.otp}</small>}
          </label>
          <div className="otp-timer" aria-live="polite">
            {otpStatus === 'sending'
              ? 'Sending your verification code…'
              : secondsRemaining > 0
              ? <>Code expires in <strong>{formatTime(secondsRemaining)}</strong></>
              : <span className="error">This code has expired.</span>}
          </div>
          {notice && <div className={`auth-notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.message}</div>}
          <button className="btn btn-primary btn-full auth-submit" type="submit" disabled={submitting || otpStatus !== 'sent' || secondsRemaining <= 0}>
            {submitting ? 'Verifying…' : 'Verify OTP and Create Account'}
          </button>
          {otpChallenge.otpMode !== 'development-test' && (
            <button className="resend-code" type="button" onClick={handleResendSignupOtp} disabled={submitting || resendRemaining > 0}>
              {resendRemaining > 0 ? `Resend code in ${formatTime(resendRemaining)}` : 'Resend OTP'}
            </button>
          )}
        </form>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-form-heading">
            <h2>{role === 'doctor' ? 'Doctor' : role === 'patient' ? 'Patient' : 'Receptionist'} details</h2>
            <span>All fields are required</span>
          </div>
          {(role === 'doctor' || role === 'receptionist') && <AdminNotice role={role} />}
          <div className="auth-fields-grid">
            <Field name="fullName" label="Full Name" value={form.fullName || ''} onChange={handleChange} error={errors.fullName} placeholder="Enter your full name" autoComplete="name" />
            <Field name="email" label="Email Address" value={form.email || ''} onChange={handleChange} error={errors.email} type="email" placeholder="you@example.com" autoComplete="email" />
            <Field name="mobile" label="Mobile Number" value={form.mobile || ''} onChange={handleChange} error={errors.mobile} type="tel" placeholder="+1 555 123 4567" autoComplete="tel" />
            {role === 'patient' && (
              <>
                <Field name="dateOfBirth" label="Date of Birth" value={form.dateOfBirth || ''} onChange={handleChange} error={errors.dateOfBirth} type="date" autoComplete="bday" max={MAX_DATE_OF_BIRTH} />
                <SelectField name="gender" label="Gender" value={form.gender || ''} onChange={handleChange} error={errors.gender} options={['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other']} />
              </>
            )}
            {signupFields[role].map(field => field.type === 'select'
              ? <SelectField key={field.name} name={field.name} label={field.label} value={form[field.name] || ''} onChange={handleChange} error={errors[field.name]} options={field.name === 'specialization' ? specializations : field.name === 'department' ? departments : field.options} />
              : <Field key={field.name} name={field.name} label={field.label} value={form[field.name] || ''} onChange={handleChange} error={errors[field.name]} type={field.type} placeholder={field.placeholder} min={field.name === 'experience' ? 0 : undefined} max={field.name === 'experience' ? 70 : undefined} />
            )}
            <PasswordField name="password" label="Password" value={form.password || ''} onChange={handleChange} error={errors.password} visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="new-password" hint="At least 8 characters, including upper/lowercase, a number, and a symbol." />
            <PasswordField name="confirmPassword" label="Confirm Password" value={form.confirmPassword || ''} onChange={handleChange} error={errors.confirmPassword} visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="new-password" />
          </div>
          <label className="terms-check">
            <input type="checkbox" checked={Boolean(form.termsAccepted)} onChange={event => updateForm(setForm, setErrors, 'termsAccepted', event.target.checked)} aria-invalid={Boolean(errors.termsAccepted)} />
            <span>I agree to the Terms and Conditions.</span>
          </label>
          {catalogError && (role === 'doctor' || role === 'receptionist')
            && <div className="auth-notice error" role="alert">{catalogError} <button type="button" className="resend-code" onClick={() => setCatalogRetry(value => value + 1)}>Retry</button></div>}
          {errors.termsAccepted && <small className="error terms-error">{errors.termsAccepted}</small>}
          {notice && <div className={`auth-notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.message}</div>}
          <button className="btn btn-primary btn-full auth-submit" type="submit" disabled={submitting || ((role === 'doctor' || role === 'receptionist') && !catalogReady)}>
            {submitting
              ? role === 'patient' ? 'Sending OTP…' : 'Submitting…'
              : role === 'patient' ? 'Send OTP' : `Create ${role[0].toUpperCase()}${role.slice(1)} Account`}
          </button>
        </form>
      ))}
      {!role && <p className="role-prompt">Choose an account type to see your registration form.</p>}
      <p className="auth-switch">Already have an account? <Link to="/signin">Sign In</Link></p>
      <p className="auth-security-note"><LockKeyhole size={14} /> Your account details are sent securely to DocCare.</p>
    </AuthLayout>
  );
}

export function Login() {
  const location = useLocation();
  const [role, setRole] = useState(null);
  const [form, setForm] = useState({ identifier: '', password: '', rememberMe: false });
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(() => location.state?.signupSuccess
    ? { type: 'success', message: 'Your patient account is verified and ready. Please sign in.' }
    : null);
  const [submitting, setSubmitting] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otp, setOtp] = useState('');
  const [otpStatus, setOtpStatus] = useState('idle');
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [resendRemaining, setResendRemaining] = useState(0);
  const loginRequestLockRef = useRef(false);
  const loginResendLockRef = useRef(false);
  const loginVerificationLockRef = useRef(false);
  const loginCompletionLockRef = useRef(false);
  const loginInitialSendRef = useRef(null);
  const loginAttemptKeyRef = useRef(null);
  const loginWidgetInstanceRef = useRef(null);
  const loginResendAvailableAtRef = useRef(0);
  const navigate = useNavigate();

  const completePatientSignIn = useCallback(async (providerResponse, challengeId) => {
    if (loginCompletionLockRef.current) return;
    const providerToken = providerResponse?.type === 'success' && typeof providerResponse.message === 'string'
      ? providerResponse.message
      : null;
    if (!providerToken) {
      loginVerificationLockRef.current = false;
      setSubmitting(false);
      setNotice({ type: 'error', message: 'MSG91 did not return a valid verification token.' });
      return;
    }

    loginCompletionLockRef.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      const response = await verifyOtp({ challengeId, accessToken: providerToken });
      redirectAuthenticatedUser(response, 'patient', navigate);
    } catch (error) {
      setNotice({ type: 'error', message: error.message });
      setOtpStatus('error');
    } finally {
      loginCompletionLockRef.current = false;
      loginVerificationLockRef.current = false;
      setSubmitting(false);
    }
  }, [navigate]);

  const completeStaffSignIn = useCallback(async (providerResponse, challengeId) => {
    if (loginCompletionLockRef.current) return;
    const providerToken = providerResponse?.type === 'success' && typeof providerResponse.message === 'string'
      ? providerResponse.message
      : null;
    if (!providerToken) {
      loginVerificationLockRef.current = false;
      setSubmitting(false);
      setNotice({ type: 'error', message: 'MSG91 did not return a valid verification token.' });
      return;
    }

    loginCompletionLockRef.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      const response = await verifyStaffLoginOtp({ challengeId, accessToken: providerToken });
      redirectAuthenticatedUser(response, role, navigate);
    } catch (error) {
      setNotice({ type: 'error', message: error.message });
      setOtpStatus('error');
    } finally {
      loginCompletionLockRef.current = false;
      loginVerificationLockRef.current = false;
      setSubmitting(false);
    }
  }, [navigate, role]);

  useEffect(() => {
    if (!otpChallenge || secondsRemaining <= 0) return undefined;
    const timer = window.setTimeout(() => setSecondsRemaining(seconds => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [otpChallenge, secondsRemaining]);

  useEffect(() => {
    if (!otpChallenge || resendRemaining <= 0) return undefined;
    const timer = window.setTimeout(() => setResendRemaining(seconds => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [otpChallenge, resendRemaining]);

  const startLoginMsg91Send = useCallback(async challenge => {
    if (!challenge || challenge.otpMode === 'development-test') return;
    if (loginInitialSendRef.current === challenge.id) return;
    loginInitialSendRef.current = challenge.id;

    let widgetInstanceId;
    let otpSent = false;
    const onWidgetFailure = error => {
      const failure = classifyMsg91Error(error);
      setOtpStatus(otpSent && ['OTP_INVALID', 'OTP_RESEND_LIMIT', 'OTP_PROVIDER_ERROR'].includes(failure.code)
        ? 'sent'
        : 'error');
      loginVerificationLockRef.current = false;
      setSubmitting(false);
      setNotice({ type: 'error', message: failure.message });
    };

    try {
      const authorization = await authorizeLoginOtpSend({
        challengeId: challenge.id,
        purpose: role === 'patient' ? 'login' : 'staff-login',
      });
      if (!authorization.sendAuthorized) {
        setOtpStatus('sent');
        setNotice({ type: 'success', message: 'A verification code was sent to your registered mobile number.' });
        return;
      }

      widgetInstanceId = await initializeMsg91Widget({
        ...challenge.widget,
        success: data => {
          void (role === 'patient'
            ? completePatientSignIn(data, challenge.id)
            : completeStaffSignIn(data, challenge.id));
        },
        failure: onWidgetFailure,
      });
      if (loginWidgetInstanceRef.current && loginWidgetInstanceRef.current !== widgetInstanceId) {
        destroyMsg91Widget(loginWidgetInstanceRef.current);
      }
      loginWidgetInstanceRef.current = widgetInstanceId;
      await sendMsg91Otp(
        challenge.widget.identifier,
        () => {
          otpSent = true;
          setOtpStatus('sent');
          setNotice({ type: 'success', message: 'A verification code was sent to your registered mobile number.' });
        },
        onWidgetFailure,
      );
    } catch (error) {
      onWidgetFailure(error);
    } finally {
      // The widget remains active until verification or leaving this challenge.
    }
  }, [role, completePatientSignIn, completeStaffSignIn]);

  const changeRole = nextRole => {
    setRole(nextRole);
    destroyMsg91Widget(loginWidgetInstanceRef.current);
    loginWidgetInstanceRef.current = null;
    loginAttemptKeyRef.current = null;
    setForm({ identifier: '', password: '', rememberMe: false });
    setErrors({});
    setNotice(null);
    setOtpChallenge(null);
    setOtp('');
    setOtpStatus('idle');
  };
  const handleChange = event => {
    const { name, value, type, checked } = event.target;
    setForm(current => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    setErrors(current => ({ ...current, [name]: undefined }));
  };
  const handleSignIn = async event => {
    event.preventDefault();
    if (submitting || loginRequestLockRef.current || !role) return;
    const nextErrors = {};
    if (!form.identifier.trim()) nextErrors.identifier = 'Enter your email address.';
    else if (role === 'patient'
      ? !EMAIL_PATTERN.test(form.identifier.trim()) && !isMobileNumber(form.identifier.trim())
      : !EMAIL_PATTERN.test(form.identifier.trim())) {
      nextErrors.identifier = role === 'patient' ? 'Enter a valid email address or mobile number.' : 'Enter a valid email address.';
    }
    if (!form.password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
    setNotice(null);
    if (Object.keys(nextErrors).length) return;

    loginRequestLockRef.current = true;
    if (!loginAttemptKeyRef.current) loginAttemptKeyRef.current = createLoginAttemptKey();
    setSubmitting(true);
    try {
      const response = await signIn(
        {
          role,
          ...(role === 'patient' ? { identifier: form.identifier.trim() } : { email: form.identifier.trim() }),
          password: form.password,
          ...(role !== 'patient' ? { rememberMe: form.rememberMe } : {}),
        },
        loginAttemptKeyRef.current,
      );
      if (role === 'patient' || role === 'doctor' || role === 'receptionist') {
        const isDevelopmentTestMode = response.otpMode === 'development-test';
        const isMsg91Mode = response.otpMode === 'msg91';
        if (response.requiresOtp !== true
          || !response.challengeId
          || (isDevelopmentTestMode && response.widget)
          || (!isDevelopmentTestMode && (!isMsg91Mode || !response.widget))) {
          throw new Error(role === 'patient'
            ? 'The authentication service did not return a patient verification challenge.'
            : 'The authentication service did not return a staff verification challenge.');
        }
        setOtpStatus(isDevelopmentTestMode ? 'sent' : 'sending');
        setNotice({
          type: 'info',
          message: isDevelopmentTestMode
            ? 'Development test OTP mode is active for this designated test account.'
            : 'Preparing secure OTP verification…',
        });
        const challenge = {
          id: response.challengeId,
          otpMode: response.otpMode,
          ...(response.widget ? { widget: response.widget } : {}),
        };
        setOtpChallenge(challenge);
        void startLoginMsg91Send(challenge);
        setSecondsRemaining(timerSeconds(response.expiresInSeconds, 300));
        const resendDelay = timerSeconds(response.resendAfterSeconds, 30, true);
        loginResendAvailableAtRef.current = Date.now() + resendDelay * 1000;
        setResendRemaining(resendDelay);
        setOtp('');
        return;
      }
      redirectAuthenticatedUser(response, role, navigate);
    } catch (error) {
      setNotice({ type: 'error', message: error.message });
    } finally {
      setSubmitting(false);
      loginRequestLockRef.current = false;
    }
  };
  const handleVerifyOtp = async event => {
    event.preventDefault();
    if (submitting || loginVerificationLockRef.current || !otpChallenge) return;
    if (secondsRemaining <= 0) {
      setNotice({ type: 'error', message: 'This OTP has expired. Request a new code to continue.' });
      return;
    }
    if (!/^\d{4}$/.test(otp)) {
      setErrors({ otp: 'Enter the four-digit code sent to your mobile number.' });
      return;
    }
    if (otpStatus !== 'sent') {
      setNotice({ type: 'error', message: 'Wait until MSG91 has sent the verification code before continuing.' });
      return;
    }
    setErrors({});
    setNotice(null);
    loginVerificationLockRef.current = true;
    setSubmitting(true);
    try {
      if (otpChallenge.otpMode === 'development-test') {
        const response = role === 'patient'
          ? await verifyOtp({ challengeId: otpChallenge.id, testOtp: otp })
          : await verifyStaffLoginOtp({ challengeId: otpChallenge.id, testOtp: otp });
        redirectAuthenticatedUser(response, role, navigate);
        return;
      }
      await verifyMsg91Otp(otp);
    } catch (error) {
      loginVerificationLockRef.current = false;
      setNotice({ type: 'error', message: classifyMsg91Error(error).message });
      setSubmitting(false);
    } finally {
      if (otpChallenge.otpMode === 'development-test') {
        loginVerificationLockRef.current = false;
        setSubmitting(false);
      }
    }
  };
  const handleResend = async () => {
    if (submitting
      || loginResendLockRef.current
      || !otpChallenge
      || resendRemaining > 0
      || Date.now() < loginResendAvailableAtRef.current) return;
    loginResendLockRef.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      const response = role === 'patient'
        ? await resendOtp({ challengeId: otpChallenge.id })
        : await resendStaffLoginOtp({ challengeId: otpChallenge.id, purpose: 'staff-login' });
      if (response.success === false) throw new Error(response.message || 'A new verification code could not be sent.');
      setSecondsRemaining(timerSeconds(response.expiresInSeconds, 300));
      const resendDelay = timerSeconds(response.resendAfterSeconds, 30, true);
      loginResendAvailableAtRef.current = Date.now() + resendDelay * 1000;
      setResendRemaining(resendDelay);
      setErrors({});
      setOtpStatus('sending');
      await retryMsg91Otp(
        () => {
          setOtpStatus('sent');
          setOtp('');
          setNotice({ type: 'success', message: 'A new verification code was requested.' });
        },
        error => {
          const failure = classifyMsg91Error(error);
          setOtpStatus(['OTP_RESEND_LIMIT', 'OTP_PROVIDER_ERROR'].includes(failure.code) ? 'sent' : 'error');
          setNotice({ type: 'error', message: failure.message });
        },
      );
    } catch (error) {
      setNotice({ type: 'error', message: error.message });
    } finally {
      setSubmitting(false);
      loginResendLockRef.current = false;
    }
  };

  return (
    <AuthLayout variant="auth-signin">
      <header className="auth-heading">
        <span className="eyebrow">Your care, all in one place</span>
        <h1>Welcome Back</h1>
        <p>Select your account type to continue.</p>
      </header>
      <div className="auth-role-block">
        <p className="auth-section-label">Continue as</p>
        <RoleSelection selectedRole={role} onSelect={changeRole} />
      </div>
      {role && (otpChallenge
        ? (
          <form className="auth-form otp-form" onSubmit={handleVerifyOtp} noValidate>
            <button type="button" className="otp-back" disabled={submitting} onClick={() => { destroyMsg91Widget(loginWidgetInstanceRef.current); loginWidgetInstanceRef.current = null; loginInitialSendRef.current = null; loginAttemptKeyRef.current = null; setOtpChallenge(null); setOtp(''); setOtpStatus('idle'); setNotice(null); }}><ArrowLeft size={16} /> Back to sign in</button>
            <div className="auth-form-heading">
              <h2>Verify your number</h2>
              <span>{otpChallenge.otpMode === 'development-test' ? 'Development test OTP mode' : 'Patient security check'}</span>
            </div>
            <p className="otp-description">
              {otpChallenge.otpMode === 'development-test'
                ? 'Enter the server-configured test code. This mode is limited to the designated development account.'
                : 'Enter the four-digit verification code sent to your mobile number.'}
            </p>
            <label className="form-field auth-field" htmlFor="auth-otp">
              <span>4-digit code</span>
              <input
                className="auth-control otp-input"
                id="auth-otp"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                pattern="[0-9]{4}"
                required
                value={otp}
                onChange={event => { setOtp(event.target.value.replace(/\D/g, '').slice(0, 4)); setErrors({}); }}
                aria-invalid={Boolean(errors.otp)}
                aria-describedby={errors.otp ? 'auth-otp-error' : undefined}
              />
              {errors.otp && <small className="error" id="auth-otp-error">{errors.otp}</small>}
            </label>
            <div className="otp-timer" aria-live="polite">
              {otpStatus === 'sending'
                ? 'Sending your verification code…'
                : secondsRemaining > 0
                ? <>Code expires in <strong>{formatTime(secondsRemaining)}</strong></>
                : <span className="error">This code has expired.</span>}
            </div>
            {notice && <div className={`auth-notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.message}</div>}
            <button className="btn btn-primary btn-full auth-submit" type="submit" disabled={submitting || otpStatus !== 'sent' || secondsRemaining <= 0}>
              {submitting ? 'Verifying…' : 'Verify OTP'}
            </button>
            {otpChallenge.otpMode !== 'development-test' && (
              <button className="resend-code" type="button" onClick={handleResend} disabled={submitting || resendRemaining > 0}>
                {resendRemaining > 0 ? `Resend code in ${formatTime(resendRemaining)}` : 'Resend OTP'}
              </button>
            )}
          </form>
        )
        : (
          <form className="auth-form" onSubmit={handleSignIn} noValidate>
            <div className="auth-form-heading"><h2>{role[0].toUpperCase()}{role.slice(1)} sign in</h2><span>Secure access to your account</span></div>
            <Field
              name="identifier"
              label={role === 'patient' ? 'Email Address or Mobile Number' : 'Email Address'}
              value={form.identifier}
              onChange={handleChange}
              error={errors.identifier}
              type={role === 'patient' ? 'text' : 'email'}
              placeholder={role === 'patient' ? 'you@example.com or mobile number' : 'you@example.com'}
              autoComplete="username"
            />
            <PasswordField name="password" label="Password" value={form.password} onChange={handleChange} error={errors.password} visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="current-password" />
            <div className="auth-options">
              {role !== 'patient' && <label className="remember"><input type="checkbox" name="rememberMe" checked={form.rememberMe} onChange={handleChange} /> Remember Me</label>}
              {role === 'patient' && <span />}
              {role !== 'patient' && <button className="forgot-link" type="button" onClick={() => setNotice({ type: 'info', message: 'Password recovery is not available in this frontend yet.' })}>Forgot Password?</button>}
            </div>
            {notice && <div className={`auth-notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.message}</div>}
            <button className="btn btn-primary btn-full auth-submit" type="submit" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
        ))}
      {!role && <p className="role-prompt">Choose your account type to continue to sign in.</p>}
      <p className="auth-switch">Don't have an account? <Link to="/signup">Sign Up</Link></p>
      <p className="auth-security-note"><LockKeyhole size={14} /> Your account is verified securely by DocCare.</p>
    </AuthLayout>
  );
}

function redirectAuthenticatedUser(response, expectedRole, navigate) {
  const role = normalizeRole(response?.user?.role || response?.role);
  if (response?.authenticated !== true || !role) {
    throw new Error('Your credentials could not be verified. Please try again.');
  }
  if (role !== expectedRole) {
    throw new Error('The verified account type does not match your selection.');
  }
  navigate(DASHBOARDS[role], { replace: true });
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

function timerSeconds(value, fallback, allowZero = false) {
  return Number.isFinite(value) && (allowZero ? value >= 0 : value > 0) ? Math.floor(value) : fallback;
}

function isMobileNumber(value) {
  const digits = value.replace(/\D/g, '').length;
  return PHONE_PATTERN.test(value) && digits >= 7 && digits <= 15;
}
