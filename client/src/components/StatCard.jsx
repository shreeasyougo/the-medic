import React from 'react'
import { motion } from 'framer-motion'

const trendConfig = {
  Normal: { label: 'Normal', pill: 'badge-normal', arrow: '→', glow: 'rgba(16,185,129,0.12)' },
  High:   { label: 'High',   pill: 'badge-high',   arrow: '↑', glow: 'rgba(239,68,68,0.12)' },
  Low:    { label: 'Low',    pill: 'badge-low',    arrow: '↓', glow: 'rgba(245,158,11,0.12)' },
}

export default function StatCard({ title, value, unit = 'mg/dL', trend, icon, color = 'bg-primary-50 text-primary', delay = 0 }) {
  const cfg = trendConfig[trend] || null

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
      className="glass-card stat-card-3d rounded-2xl p-5 relative overflow-hidden group cursor-default"
    >
      {/* Background glow blob */}
      <div
        className="absolute -top-8 -right-8 w-24 h-24 rounded-full blur-2xl transition-all duration-700 pointer-events-none"
        style={{ background: cfg?.glow || 'rgba(72,123,164,0.08)', opacity: 0.7 }}
      />
      {/* Bottom shimmer line on hover */}
      <div className="absolute bottom-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

      <div className="flex items-start justify-between mb-4 relative z-10">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm transition-all duration-300 group-hover:scale-110 group-hover:rotate-3 ${color}`}>
          {icon}
        </div>
        {cfg && (
          <span className={`text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-full flex items-center gap-1 ${cfg.pill}`}>
            <span className="text-[11px] leading-none">{cfg.arrow}</span>
            {cfg.label}
          </span>
        )}
      </div>

      <div className="relative z-10">
        <p className="text-[10px] text-text-secondary font-bold tracking-[0.12em] uppercase mb-2 leading-tight">{title}</p>
        <div className="flex items-baseline gap-1.5">
          <span className="text-[2rem] font-black text-text-heading tracking-tight tabular-nums leading-none">
            {value}
          </span>
          <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider pb-0.5">{unit}</span>
        </div>
      </div>
    </motion.div>
  )
}
