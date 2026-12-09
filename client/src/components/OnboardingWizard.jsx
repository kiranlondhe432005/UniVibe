import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MAHARASHTRA_UNIVERSITIES, DEFAULT_UNIVERSITY } from '../data/universities';
import '../pages/OnboardingAuth.css';

const COUNTRY_CODES = [
  { flag: '🇮🇳', code: '+91 (IN)' },
  { flag: '🇺🇸', code: '+1 (US)' },
  { flag: '🇬🇧', code: '+44 (UK)' },
  { flag: '🇸🇬', code: '+65 (SG)' },
];

const STUDENT_DEPARTMENTS = [
  'Computer Engineering',
  'Computer Science & Engineering',
  'Information Technology',
  'Electronics & Telecommunication',
  'Data Science & AI',
  'Mechanical Engineering',
  'Civil Engineering',
  'Electrical Engineering',
];

const TEACHER_DEPARTMENTS = [
  'Computer Engineering',
  'Computer Science & Engineering',
  'Information Technology',
  'Electronics & Communication',
  'Information Systems',
  'Data Science & AI',
  'Mechanical Engineering',
];

const SEMESTERS = [
  'Semester 1 (1st Year)',
  'Semester 2 (1st Year)',
  'Semester 3 (2nd Year)',
  'Semester 4 (2nd Year)',
  'Semester 5 (3rd Year)',
  'Semester 6 (3rd Year)',
  'Semester 7 (4th Year)',
  'Semester 8 (4th Year)',
];

const DESIGNATIONS = [
  'Professor & Senior Chair',
  'Associate Professor',
  'Assistant Professor',
  'Teaching Assistant / Lecturer',
];

const GRAD_YEARS = ['2026', '2027', '2028', '2029'];
const EXP_RANGES = ['1-3 Yrs', '3-5 Yrs', '5-10 Yrs', '10+ Yrs'];
const GENDERS = ['Male', 'Female', 'Non-Binary', 'Other'];

const ROLE_CONFIG = {
  student: {
    steps: [
      { name: 'Account Setup', tabTitle: 'Credentials', optional: false, percent: 25 },
      { name: 'Personal Details', tabTitle: 'Personal Info', optional: false, percent: 50 },
      { name: 'Academic Vault', tabTitle: 'Academic Vault', optional: false, percent: 75 },
      { name: 'Verification', tabTitle: 'ID Verification', optional: true, percent: 100 },
    ],
    loginPromptPrefix: 'Already verified?',
    loginLinkText: 'Log in to Campus Vault',
    step1BadgeIcon: 'shield_person',
    step1BadgeText: 'Step 1 of 4 • Credentials',
    step1Title: 'Create your student account',
    emailLabel: 'University / Personal Email',
    emailPlaceholder: 'e.g. alex.chen@university.in',
    emailHint: 'Official college .in address earns instant tier-1 verified status',
    termsTextPrefix: "I agree to UniVibe's ",
    termsLinkText: 'Honor Code',
    termsTextSuffix: ' and acknowledge the institutional verification protocols.',
    namePlaceholder: 'e.g. Kiran Londhe',
    dobDefault: '2003-05-14',
    step2Subtitle: 'Provide your accurate name as it appears on your official college ID card.',
    step2NextText: 'Continue to Academic Profile',
    step3BadgeText: 'Step 3 of 4 • Academic Vault',
    step3Title: 'Academic Profile',
    step3Subtitle: 'Select your enrolled institution and degree path to calibrate your course community.',
    uniLabel: 'University / College',
    deptLabel: 'Major / Department',
    step3NextText: 'Continue to Verification',
    step4BadgeText: 'Step 4 of 4 • Student ID Verification',
    step4Title: 'Verify Student Standing',
    step4Subtitle: 'Upload your Student ID badge or admission letter to claim your verified peer badge.',
    uploadTrustText: 'Encrypted & reviewed strictly by UniVibe trust operators',
    bannerText: 'Instant verification badge unlocks after scan',
    bannerEst: 'EST. 2 MIN',
    trustFooterLeft: 'Institutional privacy protected • 256-bit TLS encrypted',
    trustFooterRight: 'Vault API Online',
    mini3Title: 'Step 3: Academic Profile',
    mini3Desc: 'College, Major, Semester, Grad year',
    mini3TagLeft: 'SPPU / Mumbai / MH Univs',
    mini3TagRight: 'Semester 1-8',
    mini4Title: 'Step 4: Student Verification',
    mini4Desc: 'Instant ID OCR scan & fast-track pass',
    perksTitle: 'Campus Perks Unlocked',
    perksBody: 'Verified students get free access to shared project drives, alumni mentorship circles, and inter-collegiate hack vaults.',
    redirectTarget: '/dashboard',
  },
  teacher: {
    steps: [
      { name: 'Teacher Credentials', tabTitle: 'Credentials', optional: false, percent: 25 },
      { name: 'Personal Details', tabTitle: 'Personal Info', optional: false, percent: 50 },
      { name: 'Faculty & Dept', tabTitle: 'Faculty & Dept', optional: false, percent: 75 },
      { name: 'Staff Verification', tabTitle: 'Staff Verification', optional: true, percent: 100 },
    ],
    loginPromptPrefix: 'Already registered?',
    loginLinkText: 'Log in to Faculty Vault',
    step1BadgeIcon: 'badge',
    step1BadgeText: 'Step 1 of 4 • Teacher Credentials',
    step1Title: 'Create your educator account',
    emailLabel: 'University / Institutional Email',
    emailPlaceholder: 'e.g. prof.sharma@sppu.ac.in',
    emailHint: 'Official faculty domain grants verified instructor badge automatically upon identity validation.',
    termsTextPrefix: "I agree to UniVibe's ",
    termsLinkText: 'Faculty Code of Conduct',
    termsTextSuffix: ' and acknowledge academic grading, honor pledge moderation, & verification protocols.',
    namePlaceholder: 'e.g. Dr. Rajesh Sharma',
    dobDefault: '1985-04-12',
    step2Subtitle: 'Provide your legal name as it appears on official institutional records.',
    step2NextText: 'Continue to Faculty Profile',
    step3BadgeText: 'Step 3 of 4 • Faculty & Dept',
    step3Title: 'Faculty & Department Mapping',
    step3Subtitle: 'Specify your university affiliation, academic designation, and course department.',
    uniLabel: 'University / Institute',
    deptLabel: 'Department / Faculty',
    step3NextText: 'Continue to Staff Verification',
    step4BadgeText: 'Step 4 of 4 • Staff Verification',
    step4Title: 'Verify Faculty Standing',
    step4Subtitle: 'Upload your Staff ID badge or appointment letter for campus administrator review.',
    uploadTrustText: 'Encrypted & reviewed strictly by campus verification trust operators',
    bannerText: 'Instant instructor badge unlocks upon administrative check',
    bannerEst: 'EST. 24 HRS',
    trustFooterLeft: 'FERPA & Institutional Data Compliant • 256-bit TLS encrypted',
    trustFooterRight: 'Faculty Registry Node Active',
    mini3Title: 'Step 3: Faculty & Dept',
    mini3Desc: 'College, Department, Designation, Tenure',
    mini3TagLeft: 'SPPU / Mumbai / MH Univs',
    mini3TagRight: 'Designation',
    mini4Title: 'Step 4: Staff ID Verification',
    mini4Desc: 'Staff ID badge or appointment letter',
    perksTitle: 'Faculty Privileges Unlocked',
    perksBody: 'Verified educators get instant access to official note-stamping authority, course moderation circles, and departmental syllabus vaults.',
    redirectTarget: '/teacher-dashboard',
  },
};

function getPasswordScore(val) {
  let score = 0;
  if (val.length >= 8) score++;
  if (/[A-Z]/.test(val)) score++;
  if (/[0-9]/.test(val)) score++;
  if (/[^A-Za-z0-9]/.test(val)) score++;
  return score;
}

export default function OnboardingWizard({ role = 'student' }) {
  const isTeacher = role === 'teacher';
  const cfg = ROLE_CONFIG[isTeacher ? 'teacher' : 'student'];
  const navigate = useNavigate();
  const { register } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState(COUNTRY_CODES[0]);
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const countryDropdownRef = useRef(null);
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    termsAccepted: true,
    name: '',
    dob: cfg.dobDefault,
    pronouns: 'He / Him',
    gender: 'Male',
    university: DEFAULT_UNIVERSITY,
    department: isTeacher ? TEACHER_DEPARTMENTS[0] : STUDENT_DEPARTMENTS[0],
    semester: SEMESTERS[2],
    gradYear: '2027',
    designation: 'Associate Professor',
    experience: '3-5 Yrs',
    verificationDocName: '',
  });

  useEffect(() => {
    const handleOutside = (e) => {
      if (countryDropdownRef.current && !countryDropdownRef.current.contains(e.target)) {
        setCountryMenuOpen(false);
      }
    };
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3200);
  };

  const updateField = (field, value) => {
    setErrorMessage('');
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // Domain check (.in / .ac.in / institutional)
  const trimmedEmail = formData.email.trim().toLowerCase();
  const isVerifiedInDomain =
    trimmedEmail.includes('@') &&
    (trimmedEmail.endsWith('.in') ||
      trimmedEmail.endsWith('.ac.in') ||
      (isTeacher && (trimmedEmail.includes('faculty') || trimmedEmail.includes('univ'))));

  const pwScore = getPasswordScore(formData.password);
  const pwMatches = Boolean(formData.password && formData.confirmPassword && formData.password === formData.confirmPassword);

  const strengthColor = (idx) => {
    if (pwScore === 0 || idx > pwScore) return '#E5E7EB';
    if (pwScore === 1) return '#EF4444';
    if (pwScore === 2) return '#F59E0B';
    return '#16A34A';
  };

  const strengthLabel = isTeacher
    ? ['Too weak', 'Weak', 'Fair', 'Strong', 'Rock solid'][pwScore]
    : ['Weak', 'Weak', 'Medium', 'Strong', 'Rock solid'][pwScore];

  const strengthTextColor =
    pwScore >= 3 ? '#16A34A' : pwScore === 2 ? '#D97706' : pwScore === 1 && isTeacher ? '#EF4444' : '#6B7280';

  const goToStep = (step) => {
    if (step < 1 || step > 4) return;
    setErrorMessage('');
    setCurrentStep(step);
  };

  const handleBackNav = () => {
    if (currentStep > 1) {
      goToStep(currentStep - 1);
    } else {
      navigate('/choose-role');
    }
  };

  const handleStep1Submit = (e) => {
    e.preventDefault();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (formData.password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    if (!formData.termsAccepted) {
      setErrorMessage('Please accept the terms and verification protocols to continue.');
      return;
    }
    goToStep(2);
  };

  const handleStep2Submit = (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setErrorMessage('Please enter your legal full name.');
      return;
    }
    goToStep(3);
  };

  const handleStep3Submit = (e) => {
    e.preventDefault();
    goToStep(4);
  };

  const handleCompleteSignup = async (skippedVerification = false) => {
    if (!trimmedEmail || !trimmedEmail.includes('@') || formData.password.length < 6 || formData.password !== formData.confirmPassword) {
      setErrorMessage('Please complete Step 1 (valid email and matching password) before finishing.');
      setCurrentStep(1);
      return;
    }
    if (!formData.name.trim()) {
      setErrorMessage('Please enter your legal full name in Step 2 before finishing.');
      setCurrentStep(2);
      return;
    }

    setSubmitting(true);
    setErrorMessage('');
    try {
      await register({
        role,
        name: formData.name.trim(),
        email: trimmedEmail,
        password: formData.password,
        phone: formData.phone ? `${selectedCountry.code} ${formData.phone}` : '',
        dob: formData.dob,
        pronouns: formData.pronouns,
        gender: formData.gender,
        university: formData.university,
        department: formData.department,
        year: isTeacher ? formData.designation : formData.semester,
        semester: isTeacher ? '' : formData.semester,
        gradYear: isTeacher ? '' : formData.gradYear,
        designation: isTeacher ? formData.designation : 'Undergraduate Scholar',
        experience: isTeacher ? formData.experience : '',
        verificationDocName: skippedVerification ? '' : formData.verificationDocName,
      });

      showToast(
        isTeacher
          ? 'Faculty profile verified! Welcome to UniVibe Audit Desk'
          : 'Student account created! Welcome to UniVibe'
      );
      setTimeout(() => {
        navigate(cfg.redirectTarget);
      }, 650);
    } catch (err) {
      setErrorMessage(err?.message || 'Unable to complete registration. Please check your details.');
      if (err?.message?.toLowerCase().includes('email')) {
        setCurrentStep(1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('File exceeds 10MB limit.');
      return;
    }
    updateField('verificationDocName', file.name);
    showToast(`File selected: ${file.name} - Ready for verification!`);
  };

  const activeStepMeta = cfg.steps[currentStep - 1];

  return (
    <div className="onb-page">
      {/* Header */}
      <header className="onb-header">
        <div className="onb-header-inner">
          <Link to="/" className="onb-logo-link">
            <div className="onb-logo-badge">U</div>
            <span className="onb-logo-text">UniVibe</span>
          </Link>
          <Link to="/" className="onb-home-link">
            Back to Home
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="onb-main">
        <div className="onb-container">
          {/* Top Tracker & Back Nav */}
          <div className="onb-top-bar onb-anim-1">
            <div className="onb-back-group">
              <button type="button" onClick={handleBackNav} className="onb-back-btn">
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
                <span>Back</span>
              </button>
              <span style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>/</span>
              <span style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 500 }}>Onboarding Pipeline</span>
            </div>
            <div className="onb-login-prompt">
              <span style={{ color: '#6B7280' }}>{cfg.loginPromptPrefix}</span>
              <Link to="/login" className="onb-login-link">
                <span>{cfg.loginLinkText}</span>
                {isTeacher && <span className="material-symbols-outlined" style={{ fontSize: 15 }}>login</span>}
              </Link>
            </div>
          </div>

          {/* Step Indicator Bar */}
          <div className="onb-step-bar onb-anim-2">
            <div className="onb-step-bar-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#111827', fontWeight: 700 }}>
                  Step {currentStep} of 4
                </span>
                <span style={{ color: '#9CA3AF' }}>•</span>
                <span style={{ fontSize: '0.75rem', color: '#111827', fontWeight: 600 }}>
                  {activeStepMeta.name}
                </span>
              </div>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#16A34A' }}>
                {activeStepMeta.percent}% Complete
              </span>
            </div>

            <div className="onb-progress-track">
              <div className="onb-progress-fill" style={{ width: `${activeStepMeta.percent}%` }} />
            </div>

            <div className="onb-tabs-grid">
              {cfg.steps.map((st, idx) => {
                const stepNum = idx + 1;
                const isActive = currentStep === stepNum;
                const isDone = stepNum < currentStep;
                return (
                  <button
                    key={st.tabTitle}
                    type="button"
                    onClick={() => goToStep(stepNum)}
                    className={`onb-tab ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                  >
                    <span className="onb-tab-num">{isDone ? '✓' : stepNum}</span>
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: isActive ? 600 : 500,
                          color: isActive ? '#111827' : '#6B7280',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {st.tabTitle}
                      </span>
                      <span
                        style={{
                          fontSize: '0.625rem',
                          fontWeight: isActive || isDone ? 600 : 500,
                          color: isActive ? '#111827' : isDone ? '#16A34A' : '#9CA3AF',
                        }}
                      >
                        {isActive ? 'Active' : isDone ? 'Done' : st.optional ? 'Optional' : 'Pending'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Stage Grid */}
          <div className="onb-stage-grid">
            {/* Left Primary Interactive Form Panel */}
            <div className="onb-form-card onb-anim-3">
              <div className="onb-top-accent" />

              {errorMessage && (
                <div
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '0.75rem',
                    backgroundColor: '#FEF2F2',
                    border: '1px solid #FECACA',
                    color: '#B91C1C',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* STEP 1 */}
              {currentStep === 1 && (
                <div className="onb-step-anim" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <div>
                    <div className="onb-step-pill">
                      <span className="material-symbols-outlined" style={{ fontSize: 15, fontVariationSettings: "'FILL' 1" }}>
                        {cfg.step1BadgeIcon}
                      </span>
                      <span>{cfg.step1BadgeText}</span>
                    </div>
                    <h1 className="onb-title">{cfg.step1Title}</h1>
                    <p className="onb-subtitle">
                      Enter your official credentials to begin college verification and unlock your campus vault.
                    </p>
                  </div>

                  <form className="onb-form" onSubmit={handleStep1Submit}>
                    {/* Email */}
                    <div className="onb-field">
                      <label className="onb-label-row" htmlFor="onb-email">
                        <span>{cfg.emailLabel}</span>
                        <span
                          style={{
                            color: isVerifiedInDomain || !trimmedEmail ? '#16A34A' : '#F59E0B',
                            fontWeight: 600,
                            fontSize: '0.6875rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            backgroundColor: isVerifiedInDomain ? '#ECFDF5' : 'transparent',
                            border: isVerifiedInDomain ? '1px solid #A7F3D0' : 'none',
                            padding: isVerifiedInDomain ? '2px 8px' : 0,
                            borderRadius: 9999,
                          }}
                        >
                          {isVerifiedInDomain && (
                            <span className="material-symbols-outlined" style={{ fontSize: 13, fontVariationSettings: "'FILL' 1" }}>
                              check_circle
                            </span>
                          )}
                          <span>
                            {!trimmedEmail
                              ? isTeacher
                                ? '.in / faculty domain required'
                                : '.in preferred'
                              : isVerifiedInDomain
                              ? isTeacher
                                ? 'Verified Institutional Domain ✓'
                                : 'Verified Campus Email'
                              : isTeacher
                              ? 'Non-faculty email (standard review)'
                              : '.in preferred'}
                          </span>
                        </span>
                      </label>
                      <div className="onb-input-wrap">
                        <span
                          className="material-symbols-outlined onb-input-icon"
                          style={{ color: isVerifiedInDomain ? '#16A34A' : '#9CA3AF' }}
                        >
                          mail
                        </span>
                        <input
                          id="onb-email"
                          type="email"
                          required
                          value={formData.email}
                          onChange={(e) => updateField('email', e.target.value)}
                          placeholder={cfg.emailPlaceholder}
                          className="onb-input has-left-icon"
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.6875rem', color: '#6B7280', paddingLeft: '0.25rem' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 13, color: '#16A34A', fontVariationSettings: "'FILL' 1" }}>
                          info
                        </span>
                        <span>{cfg.emailHint}</span>
                      </div>
                    </div>

                    {/* Mobile Number */}
                    <div className="onb-field">
                      <label className="onb-label-row" htmlFor="onb-phone">
                        <span>Mobile Number (SMS verification)</span>
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div style={{ position: 'relative' }} ref={countryDropdownRef}>
                          <button
                            type="button"
                            onClick={() => setCountryMenuOpen((o) => !o)}
                            className="onb-country-btn"
                          >
                            <span>{selectedCountry.flag}</span>
                            <span>{selectedCountry.code}</span>
                            <span
                              className="material-symbols-outlined"
                              style={{
                                fontSize: 14,
                                color: '#9CA3AF',
                                transform: countryMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                transition: 'transform 0.2s',
                              }}
                            >
                              expand_more
                            </span>
                          </button>
                          {countryMenuOpen && (
                            <div className="onb-country-menu">
                              {COUNTRY_CODES.map((c) => (
                                <button
                                  key={c.code}
                                  type="button"
                                  onClick={() => {
                                    setSelectedCountry(c);
                                    setCountryMenuOpen(false);
                                  }}
                                  className="onb-country-item"
                                >
                                  <span>{c.flag}</span>
                                  <span>{c.code}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <input
                          id="onb-phone"
                          type="tel"
                          pattern="[0-9]{10}"
                          value={formData.phone}
                          onChange={(e) => updateField('phone', e.target.value)}
                          placeholder="9876543210"
                          className="onb-input"
                        />
                      </div>
                    </div>

                    {/* Password Grid */}
                    <div className="onb-two-col">
                      <div className="onb-field">
                        <label className="onb-label-row" htmlFor="onb-pw">
                          <span>Create Password</span>
                        </label>
                        <div className="onb-input-wrap">
                          <input
                            id="onb-pw"
                            type={showCreatePw ? 'text' : 'password'}
                            required
                            value={formData.password}
                            onChange={(e) => updateField('password', e.target.value)}
                            placeholder="Minimum 8 characters"
                            className="onb-input has-right-icon"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCreatePw((v) => !v)}
                            className="onb-eye-btn"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                              {showCreatePw ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', marginTop: '0.25rem' }}>
                          {[1, 2, 3, 4].map((idx) => (
                            <div
                              key={idx}
                              style={{
                                height: 6,
                                flex: 1,
                                borderRadius: 9999,
                                backgroundColor: strengthColor(idx),
                                transition: 'background-color 0.25s',
                              }}
                            />
                          ))}
                          <span style={{ fontSize: '0.625rem', fontWeight: 600, color: strengthTextColor, marginLeft: '0.25rem' }}>
                            {strengthLabel}
                          </span>
                        </div>
                      </div>

                      <div className="onb-field">
                        <label className="onb-label-row" htmlFor="onb-pw2">
                          <span>Confirm Password</span>
                          {pwMatches && (
                            <span style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#16A34A' }}>
                              Matches ✓
                            </span>
                          )}
                        </label>
                        <div className="onb-input-wrap">
                          <input
                            id="onb-pw2"
                            type={showConfirmPw ? 'text' : 'password'}
                            required
                            value={formData.confirmPassword}
                            onChange={(e) => updateField('confirmPassword', e.target.value)}
                            placeholder="Re-type password"
                            className="onb-input has-right-icon"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPw((v) => !v)}
                            className="onb-eye-btn"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                              {showConfirmPw ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                        <span style={{ fontSize: '0.625rem', color: '#6B7280' }}>
                          Must contain 1 uppercase letter, 1 number & 1 symbol
                        </span>
                      </div>
                    </div>

                    {/* Terms Checkbox */}
                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.625rem', cursor: 'pointer', marginTop: '0.25rem' }}>
                      <input
                        type="checkbox"
                        checked={formData.termsAccepted}
                        onChange={(e) => updateField('termsAccepted', e.target.checked)}
                        style={{ marginTop: 2, width: 16, height: 16, accentColor: '#111827' }}
                      />
                      <span style={{ fontSize: '0.75rem', color: '#6B7280', lineHeight: 1.5 }}>
                        {cfg.termsTextPrefix}
                        <span style={{ color: '#111827', fontWeight: 600, textDecoration: 'underline' }}>
                          {cfg.termsLinkText}
                        </span>
                        {cfg.termsTextSuffix}
                      </span>
                    </label>

                    <div style={{ paddingTop: '0.5rem' }}>
                      <button type="submit" className="onb-primary-btn">
                        <span>Continue to Step 2</span>
                        <span className="material-symbols-outlined" style={{ fontSize: 20 }}>arrow_forward</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* STEP 2 */}
              {currentStep === 2 && (
                <div className="onb-step-anim" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <div>
                    <div className="onb-step-pill">
                      <span className="material-symbols-outlined" style={{ fontSize: 15, fontVariationSettings: "'FILL' 1" }}>
                        badge
                      </span>
                      <span>Step 2 of 4 • Identity Details</span>
                    </div>
                    <h2 className="onb-title">Personal Details</h2>
                    <p className="onb-subtitle">{cfg.step2Subtitle}</p>
                  </div>

                  <form className="onb-form" onSubmit={handleStep2Submit}>
                    <div className="onb-field">
                      <label className="onb-label-row" htmlFor="onb-name">
                        <span>Legal Full Name</span>
                      </label>
                      <input
                        id="onb-name"
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => updateField('name', e.target.value)}
                        placeholder={cfg.namePlaceholder}
                        className="onb-input"
                      />
                    </div>

                    <div className="onb-two-col">
                      <div className="onb-field">
                        <label className="onb-label-row" htmlFor="onb-dob">
                          <span>Date of Birth</span>
                        </label>
                        <input
                          id="onb-dob"
                          type="date"
                          value={formData.dob}
                          onChange={(e) => updateField('dob', e.target.value)}
                          className="onb-input"
                        />
                      </div>
                      <div className="onb-field">
                        <label className="onb-label-row" htmlFor="onb-pronouns">
                          <span>Pronouns (Optional)</span>
                        </label>
                        <select
                          id="onb-pronouns"
                          value={formData.pronouns}
                          onChange={(e) => updateField('pronouns', e.target.value)}
                          className="onb-input"
                          style={{ cursor: 'pointer' }}
                        >
                          <option value="They / Them">They / Them</option>
                          <option value="He / Him">He / Him</option>
                          <option value="She / Her">She / Her</option>
                          <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                      </div>
                    </div>

                    <div className="onb-field">
                      <label className="onb-label-row">
                        <span>Gender Identity</span>
                      </label>
                      <div className="onb-pills-row">
                        {GENDERS.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => updateField('gender', g)}
                            className={`onb-pill ${formData.gender === g ? 'is-selected' : ''}`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingTop: '0.5rem' }}>
                      <button type="button" onClick={() => goToStep(1)} className="onb-secondary-btn">
                        Back
                      </button>
                      <button type="submit" className="onb-primary-btn" style={{ flex: 1 }}>
                        <span>{cfg.step2NextText}</span>
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_forward</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* STEP 3 */}
              {currentStep === 3 && (
                <div className="onb-step-anim" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <div>
                    <div className="onb-step-pill">
                      <span className="material-symbols-outlined" style={{ fontSize: 15, fontVariationSettings: "'FILL' 1" }}>
                        school
                      </span>
                      <span>{cfg.step3BadgeText}</span>
                    </div>
                    <h2 className="onb-title">{cfg.step3Title}</h2>
                    <p className="onb-subtitle">{cfg.step3Subtitle}</p>
                  </div>

                  <form className="onb-form" onSubmit={handleStep3Submit}>
                    <div className="onb-field">
                      <label className="onb-label-row" htmlFor="onb-uni">
                        <span>{cfg.uniLabel}</span>
                        <span style={{ fontSize: '0.6875rem', color: '#16A34A', fontWeight: 600 }}>
                          Maharashtra Universities
                        </span>
                      </label>
                      <select
                        id="onb-uni"
                        value={formData.university}
                        onChange={(e) => updateField('university', e.target.value)}
                        className="onb-input"
                        style={{ cursor: 'pointer' }}
                      >
                        {MAHARASHTRA_UNIVERSITIES.map((uni) => (
                          <option key={uni} value={uni}>
                            {uni}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="onb-two-col">
                      <div className="onb-field">
                        <label className="onb-label-row" htmlFor="onb-dept">
                          <span>{cfg.deptLabel}</span>
                        </label>
                        <select
                          id="onb-dept"
                          value={formData.department}
                          onChange={(e) => updateField('department', e.target.value)}
                          className="onb-input"
                          style={{ cursor: 'pointer' }}
                        >
                          {(isTeacher ? TEACHER_DEPARTMENTS : STUDENT_DEPARTMENTS).map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      {isTeacher ? (
                        <div className="onb-field">
                          <label className="onb-label-row" htmlFor="onb-desig">
                            <span>Academic Designation</span>
                          </label>
                          <select
                            id="onb-desig"
                            value={formData.designation}
                            onChange={(e) => updateField('designation', e.target.value)}
                            className="onb-input"
                            style={{ cursor: 'pointer' }}
                          >
                            {DESIGNATIONS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="onb-field">
                          <label className="onb-label-row" htmlFor="onb-sem">
                            <span>Current Semester</span>
                          </label>
                          <select
                            id="onb-sem"
                            value={formData.semester}
                            onChange={(e) => updateField('semester', e.target.value)}
                            className="onb-input"
                            style={{ cursor: 'pointer' }}
                          >
                            {SEMESTERS.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="onb-field">
                      <label className="onb-label-row">
                        <span>{isTeacher ? 'Teaching Experience' : 'Expected Graduation Year'}</span>
                      </label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        {(isTeacher ? EXP_RANGES : GRAD_YEARS).map((item) => {
                          const selected = isTeacher ? formData.experience === item : formData.gradYear === item;
                          return (
                            <button
                              key={item}
                              type="button"
                              onClick={() => updateField(isTeacher ? 'experience' : 'gradYear', item)}
                              className={`onb-pill-box ${selected ? 'is-selected' : ''}`}
                            >
                              {item}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingTop: '0.5rem' }}>
                      <button type="button" onClick={() => goToStep(2)} className="onb-secondary-btn">
                        Back
                      </button>
                      <button type="submit" className="onb-primary-btn" style={{ flex: 1 }}>
                        <span>{cfg.step3NextText}</span>
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_forward</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* STEP 4 */}
              {currentStep === 4 && (
                <div className="onb-step-anim" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <div>
                    <div className="onb-step-pill is-emerald">
                      <span className="material-symbols-outlined" style={{ fontSize: 15, fontVariationSettings: "'FILL' 1" }}>
                        verified
                      </span>
                      <span>{cfg.step4BadgeText}</span>
                    </div>
                    <h2 className="onb-title">{cfg.step4Title}</h2>
                    <p className="onb-subtitle">{cfg.step4Subtitle}</p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,application/pdf"
                      style={{ display: 'none' }}
                      onChange={handleFileSelected}
                    />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => fileInputRef.current?.click()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                      }}
                      className="onb-dropzone"
                    >
                      <div
                        style={{
                          width: 56,
                          height: 56,
                          borderRadius: '50%',
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E5E7EB',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: formData.verificationDocName ? '#16A34A' : '#111827',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 28 }}>
                          {formData.verificationDocName ? 'task_alt' : 'cloud_upload'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#111827' }}>
                          {formData.verificationDocName
                            ? `Selected: ${formData.verificationDocName}`
                            : 'Click to upload or drag & drop'}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>PNG, JPG or PDF (Max 10MB)</span>
                      </div>
                      <span
                        style={{
                          fontSize: '0.6875rem',
                          fontWeight: 500,
                          padding: '0.25rem 0.75rem',
                          borderRadius: 9999,
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E5E7EB',
                          color: '#6B7280',
                        }}
                      >
                        {cfg.uploadTrustText}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        padding: '0.75rem',
                        borderRadius: '0.75rem',
                        backgroundColor: '#ECFDF5',
                        border: '1px solid #A7F3D0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#16A34A', fontSize: '0.75rem', fontWeight: 500 }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified_user</span>
                        <span>{cfg.bannerText}</span>
                      </div>
                      <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#16A34A', whiteSpace: 'nowrap' }}>
                        {cfg.bannerEst}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', paddingTop: '0.5rem' }}>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleCompleteSignup(false)}
                        className="onb-primary-btn"
                        style={{ flex: 1 }}
                      >
                        <span>
                          {submitting ? 'Creating Account...' : 'Complete Verification & Enter Vault'}
                        </span>
                        <span className="material-symbols-outlined" style={{ fontSize: 20 }}>check_circle</span>
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleCompleteSignup(true)}
                        className="onb-secondary-btn"
                        style={{ padding: '0.875rem 1rem' }}
                      >
                        Skip for now
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Institutional Trust Footer */}
              <div className="onb-trust-footer">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#111827', fontVariationSettings: "'FILL' 1" }}>
                    lock
                  </span>
                  <span>{cfg.trustFooterLeft}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span
                    className="onb-live-dot"
                    style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#16A34A', display: 'inline-block' }}
                  />
                  <span style={{ fontWeight: 500, color: '#111827' }}>{cfg.trustFooterRight}</span>
                </div>
              </div>
            </div>

            {/* Right Rail: Overview & Step Previews */}
            <div className="onb-rail onb-anim-4">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 0.25rem' }}>
                <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, color: '#6B7280' }}>
                  Step Previews
                </span>
                <span style={{ fontSize: '0.75rem', color: '#111827', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  <span>Click to inspect</span>
                  <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#6B7280' }}>touch_app</span>
                </span>
              </div>

              {/* Mini Card 1 */}
              <div
                onClick={() => goToStep(1)}
                className={`onb-mini-card ${currentStep === 1 ? 'is-active' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        backgroundColor: currentStep === 1 ? '#111827' : currentStep > 1 ? '#16A34A' : '#F3F4F6',
                        color: currentStep >= 1 && currentStep !== 1 ? '#FFFFFF' : currentStep === 1 ? '#FFFFFF' : '#6B7280',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.625rem',
                        fontWeight: 700,
                      }}
                    >
                      {currentStep > 1 ? '✓' : '1'}
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>Step 1: Credentials</span>
                  </div>
                  <span
                    style={{
                      fontSize: '0.625rem',
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 9999,
                      backgroundColor: currentStep === 1 ? '#F3F4F6' : currentStep > 1 ? '#ECFDF5' : 'transparent',
                      border: currentStep === 1 ? '1px solid #E5E7EB' : currentStep > 1 ? '1px solid #A7F3D0' : 'none',
                      color: currentStep === 1 ? '#111827' : currentStep > 1 ? '#16A34A' : '#9CA3AF',
                    }}
                  >
                    {currentStep === 1 ? 'Active' : currentStep > 1 ? 'Done' : 'Preview'}
                  </span>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#6B7280' }}>Email, Phone, Password security</p>
                <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <div style={{ height: 4, flex: 1, backgroundColor: '#111827', borderRadius: 9999 }} />
                  <div style={{ height: 4, flex: 1, backgroundColor: '#111827', borderRadius: 9999 }} />
                </div>
              </div>

              {/* Mini Card 2 */}
              <div
                onClick={() => goToStep(2)}
                className={`onb-mini-card ${currentStep === 2 ? 'is-active' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        backgroundColor: currentStep === 2 ? '#111827' : currentStep > 2 ? '#16A34A' : '#F3F4F6',
                        color: currentStep >= 2 ? '#FFFFFF' : '#6B7280',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.625rem',
                        fontWeight: 700,
                      }}
                    >
                      {currentStep > 2 ? '✓' : '2'}
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>Step 2: Personal Details</span>
                  </div>
                  <span
                    style={{
                      fontSize: '0.625rem',
                      fontWeight: 600,
                      padding: currentStep >= 2 ? '2px 8px' : 0,
                      borderRadius: 9999,
                      backgroundColor: currentStep === 2 ? '#F3F4F6' : currentStep > 2 ? '#ECFDF5' : 'transparent',
                      border: currentStep === 2 ? '1px solid #E5E7EB' : currentStep > 2 ? '1px solid #A7F3D0' : 'none',
                      color: currentStep === 2 ? '#111827' : currentStep > 2 ? '#16A34A' : '#9CA3AF',
                    }}
                  >
                    {currentStep === 2 ? 'Active' : currentStep > 2 ? 'Done' : 'Preview'}
                  </span>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#6B7280' }}>Legal name, DOB, Pronouns, Gender</p>
                <div
                  style={{
                    marginTop: '0.75rem',
                    padding: '0.5rem',
                    backgroundColor: '#F9FAFB',
                    border: '1px solid #E5E7EB',
                    borderRadius: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.6875rem',
                    color: '#6B7280',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>person</span>
                    <span>{isTeacher ? 'As shown on institutional ID' : 'As shown on college ID'}</span>
                  </div>
                  <span style={{ color: '#111827', fontWeight: 600 }}>3 fields</span>
                </div>
              </div>

              {/* Mini Card 3 */}
              <div
                onClick={() => goToStep(3)}
                className={`onb-mini-card ${currentStep === 3 ? 'is-active' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        backgroundColor: currentStep === 3 ? '#111827' : currentStep > 3 ? '#16A34A' : '#F3F4F6',
                        color: currentStep >= 3 ? '#FFFFFF' : '#6B7280',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.625rem',
                        fontWeight: 700,
                      }}
                    >
                      {currentStep > 3 ? '✓' : '3'}
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>{cfg.mini3Title}</span>
                  </div>
                  <span
                    style={{
                      fontSize: '0.625rem',
                      fontWeight: 600,
                      padding: currentStep >= 3 ? '2px 8px' : 0,
                      borderRadius: 9999,
                      backgroundColor: currentStep === 3 ? '#F3F4F6' : currentStep > 3 ? '#ECFDF5' : 'transparent',
                      border: currentStep === 3 ? '1px solid #E5E7EB' : currentStep > 3 ? '1px solid #A7F3D0' : 'none',
                      color: currentStep === 3 ? '#111827' : currentStep > 3 ? '#16A34A' : '#9CA3AF',
                    }}
                  >
                    {currentStep === 3 ? 'Active' : currentStep > 3 ? 'Done' : 'Preview'}
                  </span>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#6B7280' }}>{cfg.mini3Desc}</p>
                <div
                  style={{
                    marginTop: '0.75rem',
                    padding: '0.5rem',
                    backgroundColor: '#F9FAFB',
                    border: '1px solid #E5E7EB',
                    borderRadius: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.6875rem',
                    color: '#6B7280',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>domain</span>
                    <span>{cfg.mini3TagLeft}</span>
                  </div>
                  <span style={{ color: '#111827', fontWeight: 600 }}>{cfg.mini3TagRight}</span>
                </div>
              </div>

              {/* Mini Card 4 */}
              <div
                onClick={() => goToStep(4)}
                className={`onb-mini-card ${currentStep === 4 ? 'is-active' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        backgroundColor: currentStep === 4 ? '#111827' : '#F3F4F6',
                        color: currentStep === 4 ? '#FFFFFF' : '#6B7280',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.625rem',
                        fontWeight: 700,
                      }}
                    >
                      4
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>{cfg.mini4Title}</span>
                  </div>
                  <span
                    style={{
                      fontSize: '0.625rem',
                      fontWeight: 600,
                      padding: currentStep === 4 ? '2px 8px' : 0,
                      borderRadius: 9999,
                      backgroundColor: currentStep === 4 ? '#F3F4F6' : 'transparent',
                      border: currentStep === 4 ? '1px solid #E5E7EB' : 'none',
                      color: currentStep === 4 ? '#111827' : '#9CA3AF',
                    }}
                  >
                    {currentStep === 4 ? 'Active' : 'Preview'}
                  </span>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#6B7280' }}>{cfg.mini4Desc}</p>
                <div
                  style={{
                    marginTop: '0.75rem',
                    padding: '0.5rem',
                    backgroundColor: '#F9FAFB',
                    border: '1px solid #E5E7EB',
                    borderRadius: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.6875rem',
                    color: '#6B7280',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>badge</span>
                    <span>Drop ID or defer</span>
                  </div>
                  <span style={{ color: '#16A34A', fontWeight: 600 }}>10 MB Max</span>
                </div>
              </div>

              {/* Perks Banner */}
              <div className="onb-perks-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', color: '#F59E0B' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified</span>
                  <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700, color: '#B45309' }}>
                    {cfg.perksTitle}
                  </span>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#78350F', lineHeight: 1.5 }}>{cfg.perksBody}</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Page Footer */}
      <footer className="onb-footer">
        <div className="onb-footer-inner">
          <p>© 2025 UniVibe Technologies Inc. All rights reserved.</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <span>Privacy</span>
            <span>Terms</span>
            <span>Honor Code</span>
          </div>
        </div>
      </footer>

      {/* Toast */}
      {toastMessage && (
        <div className="toast-container">
          <div className="toast">
            <span className="material-symbols-outlined" style={{ color: '#10B981' }}>check_circle</span>
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
}
