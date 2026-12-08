import { useState } from 'react';
import { motion } from 'framer-motion';
import { Cloud, Lock, Eye, EyeOff, ArrowRight, Loader2, X } from 'lucide-react';
import { useToast } from '../Toast';

export default function LoginModal({ open, onClose }) {
  const showToast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleCognito = () => {
    showToast('Redirecting to Amazon Cognito...', 'info');
    setTimeout(() => {
      showToast('Authenticated via Amazon Cognito!', 'success');
      onClose();
    }, 900);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email || !password) {
      showToast('Please fill in all fields.', 'error');
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      showToast('Login successful! Welcome back.', 'success');
      onClose();
    }, 1000);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[140] bg-[#0C1028]/75 backdrop-blur-sm flex items-center justify-center p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white rounded-3xl max-w-[440px] w-full p-9 shadow-2xl"
      >
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-[#E85555] cursor-pointer"
          aria-label="Close login modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center justify-center gap-3 mb-6">
          <img src="/assets/cloudthat-logo-blue.png" alt="CloudThat" className="h-9 w-auto object-contain" />
          <span className="text-slate-300 text-2xl font-light">|</span>
          <span className="text-2xl font-extrabold text-[#1E3A8A]">EvalHub</span>
        </div>

        <h2 className="text-2xl font-extrabold text-center text-[#1A2B3C] mb-1">
          Welcome back
        </h2>
        <p className="text-sm text-center text-slate-500 mb-6">
          Sign in to your EvalHub workspace
        </p>

        <button
          onClick={handleCognito}
          className="w-full py-3.5 rounded-xl bg-[#23649C] hover:bg-[#1A4E7A] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Cloud className="w-4 h-4" /> Sign in with Amazon Cognito
        </button>

        <div className="flex items-center gap-3 my-5">
          <div className="flex-1 h-px bg-slate-200" />
          <span className="text-xs text-slate-400">or sign in with credentials</span>
          <div className="flex-1 h-px bg-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1A2B3C] mb-1.5">
              Email Address <span className="text-[#E85555]">*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@cloudthat.com"
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1A2B3C] mb-1.5">
              Password <span className="text-[#E85555]">*</span>
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-[#23649C] hover:bg-[#1A4E7A] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Signing in...
              </>
            ) : (
              <>
                Sign In <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="text-center text-xs text-slate-400 mt-5 space-y-1">
          <p>Protected by AWS IAM &amp; Amazon Cognito</p>
          <p className="flex items-center justify-center gap-1.5">
            <Lock className="w-3 h-3 text-[#23649C]" /> Enterprise-grade security
          </p>
        </div>
      </motion.div>
    </div>
  );
}
