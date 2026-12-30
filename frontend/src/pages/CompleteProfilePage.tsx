import React, { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { User, Home, BookOpen, QrCode, AlertCircle, CheckCircle2, Mail, Phone, LogOut, Loader, Sparkles } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { ROLE_HOME } from '../routes/ProtectedRoute';

const BASE_HOSTELS = [
  'Cauvery Boys Hostel',
  'Tungabhadra Girls Hostel',
  'Block A', 'Block B', 'Block C', 'Block D',
  'Boys Hostel', 'Girls Hostel', 'PG Block',
];

const CompleteProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { user, completeProfile, logout, otpLoading, authLoading, error, clearError } = useAuthStore();

  const [name, setName] = useState(user?.name || '');
  const [room, setRoom] = useState(user?.room || '');
  const [hostel, setHostel] = useState(user?.hostel || '');
  const [usn, setUsn] = useState(user?.usn || '');
  const [parentEmail, setParentEmail] = useState(user?.parentEmail || '');
  const [parentPhone, setParentPhone] = useState(user?.parentPhone || '');

  const role = user?.role || 'student';
  const isStudent = role === 'student';
  const isAdmin = role === 'admin';
  const isParent = role === 'parent';
  const needsHostel = isStudent || role === 'warden' || role === 'guard';
  const needsRoom = isStudent;

  const hostelOptions = useMemo(() => {
    const list = [...BASE_HOSTELS];
    if (hostel && !list.includes(hostel)) list.unshift(hostel);
    return list;
  }, [hostel]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const parentPhoneDigits = parentPhone.replace(/\D/g, '').slice(-10);
  const phoneRegex = /^\d{10}$/;
  const isParentEmailValid = !isStudent || emailRegex.test(parentEmail.trim());
  const isParentPhoneValid = !isStudent || phoneRegex.test(parentPhoneDigits);

  const canSubmit =
    !!name.trim() &&
    (!needsRoom || !!room.trim()) &&
    (!needsHostel || !!hostel) &&
    isParentEmailValid &&
    isParentPhoneValid;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    if (!canSubmit) return;

    const ok = await completeProfile({
      name: name.trim(),
      room: needsRoom ? room.trim() : (room.trim() || ''),
      hostel: needsHostel ? hostel : (hostel || undefined),
      usn: usn.trim() || undefined,
      parentEmail: isStudent ? parentEmail.trim().toLowerCase() : undefined,
      parentPhone: isStudent ? parentPhoneDigits : undefined,
    });

    if (ok) {
      const latest = useAuthStore.getState().user;
      navigate(ROLE_HOME[latest?.role ?? role] ?? '/student/dashboard', { replace: true });
    }
  };

  if (authLoading && !user) {
    return (
      <div className="min-h-screen bg-bg-base flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_18px_36px_-12px_rgba(99,102,241,0.8)] animate-pulse">
          <QrCode size={26} className="text-white" />
        </div>
        <Loader className="animate-spin text-brand-600" size={22} />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  const completionBits = [
    !!name.trim(),
    ...(needsRoom ? [!!room.trim()] : []),
    ...(needsHostel ? [!!hostel] : []),
    ...(isStudent ? [emailRegex.test(parentEmail.trim()), isParentPhoneValid && !!parentPhoneDigits] : []),
  ];
  const completedCount = completionBits.filter(Boolean).length;

  return (
    <div className="min-h-screen relative flex items-center justify-center px-4 py-12 overflow-hidden">
      {/* Aurora backdrop */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-ink" />
      <div className="pointer-events-none absolute -top-32 -left-24 h-[420px] w-[420px] rounded-full bg-indigo-600/40 blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[440px] w-[440px] rounded-full bg-fuchsia-600/35 blur-[110px]" />
      <div className="pointer-events-none absolute top-1/4 right-1/4 h-64 w-64 rounded-full bg-rose-500/20 blur-[90px]" />
      <div className="pointer-events-none absolute inset-0 grid-overlay opacity-50" />

      <div className="relative w-full max-w-lg page-enter">

        {/* Header */}
        <div className="text-center mb-7">
          <div className="relative w-[68px] h-[68px] mx-auto mb-4">
            <div className="absolute inset-0 rounded-[24px] bg-indigo-400/50 blur-xl" />
            <div className="relative w-full h-full rounded-[24px] bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_20px_40px_-12px_rgba(99,102,241,0.85)] ring-1 ring-white/30">
              <QrCode size={32} className="text-white" />
            </div>
          </div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-indigo-200/70 mb-1.5">PassMate Profile</p>
          <h1 className="text-[28px] sm:text-[32px] font-extrabold font-sora text-white tracking-[-0.03em] leading-tight">
            {user.profileComplete ? 'Edit Your Profile' : 'Complete Your Profile'}
          </h1>
          <p className="text-indigo-100/70 mt-2 max-w-sm mx-auto text-sm leading-relaxed">
            {user.profileComplete
              ? 'Keep your PassMate details up to date.'
              : "You're almost in! Fill in a few details to set up your PassMate identity."}
          </p>

          {/* Phone badge */}
          {user?.phone && (
            <div className="inline-flex items-center gap-2 mt-3.5 px-3.5 py-1.5 bg-emerald-400/15 border border-emerald-300/25 rounded-full text-xs font-bold text-emerald-200 backdrop-blur">
              <CheckCircle2 size={13} />
              Verified: {user.phone}
            </div>
          )}
        </div>

        {/* Card */}
        <div className="relative overflow-hidden rounded-[30px] bg-white/95 backdrop-blur-xl shadow-[0_40px_90px_-30px_rgba(20,17,43,0.8)] border border-white/50 p-6 sm:p-8">
          <div className="pointer-events-none absolute -top-24 -right-16 h-48 w-48 rounded-full bg-fuchsia-400/15 blur-[60px]" />

          {/* Error banner */}
          {error && (
            <div className="relative flex items-start gap-2 p-3.5 mb-5 bg-rose-50 border border-rose-200/80 rounded-2xl text-[13px] font-semibold text-rose-700">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="relative space-y-5" noValidate>

            {/* Full Name */}
            <div className="float-label-group">
              <div className="relative">
                <User size={15} className="absolute left-3.5 top-[22px] text-text-muted z-10 pointer-events-none" />
                <input
                  id="profile-name"
                  type="text"
                  placeholder=" "
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="pl-10"
                  required
                  autoFocus
                />
                <label htmlFor="profile-name" className="pl-10">Full Name *</label>
              </div>
            </div>

            {/* Room Number — students only */}
            {needsRoom && (
              <div className="float-label-group">
                <div className="relative">
                  <Home size={15} className="absolute left-3.5 top-[22px] text-text-muted z-10 pointer-events-none" />
                  <input
                    id="profile-room"
                    type="text"
                    placeholder=" "
                    value={room}
                    onChange={e => setRoom(e.target.value)}
                    className="pl-10"
                    required
                  />
                  <label htmlFor="profile-room" className="pl-10">Room Number *</label>
                </div>
              </div>
            )}

            {/* Hostel Block */}
            {needsHostel && (
              <div className="float-label-group">
                <select
                  id="profile-hostel"
                  value={hostel}
                  onChange={e => setHostel(e.target.value)}
                  required
                >
                  <option value="" disabled>Select hostel block *</option>
                  {hostelOptions.map(h => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                <label htmlFor="profile-hostel">Hostel Block *</label>
              </div>
            )}

            {/* USN — only for students */}
            {isStudent && (
              <div className="float-label-group">
                <div className="relative">
                  <BookOpen size={15} className="absolute left-3.5 top-[22px] text-text-muted z-10 pointer-events-none" />
                  <input
                    id="profile-usn"
                    type="text"
                    placeholder=" "
                    value={usn}
                    onChange={e => setUsn(e.target.value.toUpperCase())}
                    className="pl-10 font-mono tracking-wider"
                  />
                  <label htmlFor="profile-usn" className="pl-10">USN / Enrollment No.</label>
                </div>
              </div>
            )}

            {/* Parent / Guardian Email — required for students */}
            {isStudent && (
              <div className="float-label-group">
                <div className="relative">
                  <Mail size={15} className="absolute left-3.5 top-[22px] text-text-muted z-10 pointer-events-none" />
                  <input
                    id="profile-parent-email"
                    type="email"
                    placeholder=" "
                    value={parentEmail}
                    onChange={e => setParentEmail(e.target.value)}
                    className="pl-10"
                    required
                  />
                  <label htmlFor="profile-parent-email" className="pl-10">Parent / Guardian Email *</label>
                </div>
                {parentEmail.trim() && !emailRegex.test(parentEmail.trim()) && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-500 flex items-center gap-1">
                    <AlertCircle size={12} /> Enter a valid email address.
                  </p>
                )}
              </div>
            )}

            {/* Parent / Guardian Phone — required for students */}
            {isStudent && (
              <div className="float-label-group">
                <div className="relative">
                  <Phone size={15} className="absolute left-3.5 top-[22px] text-text-muted z-10 pointer-events-none" />
                  <span className="absolute left-10 top-[21px] text-sm font-bold text-text-muted z-10 pointer-events-none">+91</span>
                  <input
                    id="profile-parent-phone"
                    type="tel"
                    inputMode="numeric"
                    placeholder=" "
                    value={parentPhone}
                    onChange={e => setParentPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="pl-[4.5rem] font-mono tracking-wider"
                    maxLength={10}
                    required
                  />
                  <label htmlFor="profile-parent-phone" className="pl-[4.5rem]">Parent / Guardian Mobile *</label>
                </div>
                {parentPhone && !isParentPhoneValid && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-500 flex items-center gap-1">
                    <AlertCircle size={12} /> Enter a valid 10-digit mobile number.
                  </p>
                )}
              </div>
            )}

            {isParent && (
              <p className="text-xs text-text-secondary bg-bg-muted/70 border border-border/70 rounded-2xl p-3.5 leading-relaxed">
                Parent accounts don't need a room or hostel. You'll receive approval links from your ward's pass requests.
              </p>
            )}
            {isAdmin && (
              <p className="text-xs text-text-secondary bg-bg-muted/70 border border-border/70 rounded-2xl p-3.5 leading-relaxed">
                Admin accounts only need a display name.
              </p>
            )}

            {/* Progress visual */}
            <div className="bg-bg-muted/60 border border-border/70 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[10.5px] font-extrabold text-text-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
                  <Sparkles size={11} className="text-fuchsia-500" /> Profile completion
                </p>
                <span className="text-[11px] font-extrabold text-brand-700 tabular-nums">{completedCount}/{completionBits.length}</span>
              </div>
              <div className="flex gap-1.5">
                {completionBits.map((done, i) => (
                  <div
                    key={i}
                    className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${done ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 shadow-[0_0_10px_rgba(139,92,246,0.55)]' : 'bg-border'}`}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={otpLoading || !canSubmit}
              className="btn btn-primary w-full h-12 text-[15px] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {otpLoading ? (
                <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Saving...</>
              ) : (
                <><CheckCircle2 size={18} /> {user.profileComplete ? 'Save Changes' : 'Save & Enter Dashboard'}</>
              )}
            </button>

            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-text-muted">* Required fields</p>
              <button
                type="button"
                onClick={handleLogout}
                className="text-xs font-bold text-text-secondary hover:text-rose-600 flex items-center gap-1 transition-colors"
              >
                <LogOut size={12} /> Sign out
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default CompleteProfilePage;
