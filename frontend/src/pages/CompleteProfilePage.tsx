import React, { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { User, Home, BookOpen, QrCode, AlertCircle, CheckCircle2, Mail, Phone, LogOut, Loader } from 'lucide-react';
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
      <div className="min-h-screen bg-bg-base flex items-center justify-center">
        <Loader className="animate-spin text-accent-primary" size={36} />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg page-enter">

        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-accent-primary to-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
            <QrCode size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-extrabold font-sora text-text-primary">
            {user.profileComplete ? 'Edit Your Profile' : 'Complete Your Profile'}
          </h1>
          <p className="text-text-muted mt-2 max-w-sm mx-auto">
            {user.profileComplete
              ? 'Keep your PassMate details up to date.'
              : "You're almost in! Fill in a few details to set up your PassMate identity."}
          </p>

          {/* Phone badge */}
          {user?.phone && (
            <div className="inline-flex items-center gap-2 mt-3 px-3 py-1.5 bg-blue-50 border border-blue-100 rounded-full text-xs font-semibold text-blue-700">
              <CheckCircle2 size={12} />
              Verified: {user.phone}
            </div>
          )}
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-xl shadow-blue-900/5 border border-border p-6 sm:p-8">

          {/* Error banner */}
          {error && (
            <div className="flex items-start gap-2 p-3 mb-5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>

            {/* Full Name */}
            <div className="float-label-group">
              <div className="relative">
                <User size={15} className="absolute left-3 top-[22px] text-text-muted z-10 pointer-events-none" />
                <input
                  id="profile-name"
                  type="text"
                  placeholder=" "
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="pl-9"
                  required
                  autoFocus
                />
                <label htmlFor="profile-name" className="pl-9">Full Name *</label>
              </div>
            </div>

            {/* Room Number — students only */}
            {needsRoom && (
              <div className="float-label-group">
                <div className="relative">
                  <Home size={15} className="absolute left-3 top-[22px] text-text-muted z-10 pointer-events-none" />
                  <input
                    id="profile-room"
                    type="text"
                    placeholder=" "
                    value={room}
                    onChange={e => setRoom(e.target.value)}
                    className="pl-9"
                    required
                  />
                  <label htmlFor="profile-room" className="pl-9">Room Number *</label>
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
                  <BookOpen size={15} className="absolute left-3 top-[22px] text-text-muted z-10 pointer-events-none" />
                  <input
                    id="profile-usn"
                    type="text"
                    placeholder=" "
                    value={usn}
                    onChange={e => setUsn(e.target.value.toUpperCase())}
                    className="pl-9 font-mono tracking-wider"
                  />
                  <label htmlFor="profile-usn" className="pl-9">USN / Enrollment No.</label>
                </div>
              </div>
            )}

            {/* Parent / Guardian Email — required for students */}
            {isStudent && (
              <div className="float-label-group">
                <div className="relative">
                  <Mail size={15} className="absolute left-3 top-[22px] text-text-muted z-10 pointer-events-none" />
                  <input
                    id="profile-parent-email"
                    type="email"
                    placeholder=" "
                    value={parentEmail}
                    onChange={e => setParentEmail(e.target.value)}
                    className="pl-9"
                    required
                  />
                  <label htmlFor="profile-parent-email" className="pl-9">Parent / Guardian Email *</label>
                </div>
                {parentEmail.trim() && !emailRegex.test(parentEmail.trim()) && (
                  <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                    <AlertCircle size={12} /> Enter a valid email address.
                  </p>
                )}
              </div>
            )}

            {/* Parent / Guardian Phone — required for students */}
            {isStudent && (
              <div className="float-label-group">
                <div className="relative">
                  <Phone size={15} className="absolute left-3 top-[22px] text-text-muted z-10 pointer-events-none" />
                  <span className="absolute left-9 top-[22px] text-sm text-text-muted z-10 pointer-events-none">+91</span>
                  <input
                    id="profile-parent-phone"
                    type="tel"
                    inputMode="numeric"
                    placeholder=" "
                    value={parentPhone}
                    onChange={e => setParentPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="pl-[4.25rem] font-mono tracking-wider"
                    maxLength={10}
                    required
                  />
                  <label htmlFor="profile-parent-phone" className="pl-[4.25rem]">Parent / Guardian Mobile *</label>
                </div>
                {parentPhone && !isParentPhoneValid && (
                  <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                    <AlertCircle size={12} /> Enter a valid 10-digit mobile number.
                  </p>
                )}
              </div>
            )}

            {isParent && (
              <p className="text-xs text-text-muted bg-bg-muted rounded-xl p-3">
                Parent accounts don't need a room or hostel. You'll receive approval links from your ward's pass requests.
              </p>
            )}
            {isAdmin && (
              <p className="text-xs text-text-muted bg-bg-muted rounded-xl p-3">
                Admin accounts only need a display name.
              </p>
            )}

            {/* Progress visual */}
            <div className="bg-bg-muted rounded-xl p-4 space-y-2">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider">Profile Completion</p>
              <div className="flex gap-1.5">
                {[
                  !!name.trim(),
                  ...(needsRoom ? [!!room.trim()] : []),
                  ...(needsHostel ? [!!hostel] : []),
                  ...(isStudent ? [emailRegex.test(parentEmail.trim()), isParentPhoneValid && !!parentPhoneDigits] : []),
                ].map((done, i) => (
                  <div
                    key={i}
                    className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${done ? 'bg-accent-primary' : 'bg-border'}`}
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
                className="text-xs font-semibold text-text-secondary hover:text-red-600 flex items-center gap-1"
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
