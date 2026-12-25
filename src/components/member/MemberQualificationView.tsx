import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { QualificationRecord, QualificationRule } from '../../types';
import { useApp } from '../../context/AppContext';
import { getT } from '../../i18n/translations';
import { StatusLabel } from '../CommonUI';
import { ShieldCheck, Info } from 'lucide-react';

interface MemberQualificationViewProps {
  records: QualificationRecord[];
  rules: QualificationRule[];
}

export const MemberQualificationView: React.FC<MemberQualificationViewProps> = ({
  records,
  rules,
}) => {
  const { profile, language } = useApp();
  const t = getT(language);

  const latest = records.length > 0 ? records[records.length - 1] : null;
  const targetVol = latest?.targetVolume || 4000;
  const currentQv = latest?.qualifyingVolume || 0;
  const pct = Math.min(100, Math.round((currentQv / Math.max(targetVol, 1)) * 100));

  const chartData = records.map((r) => ({
    month: r.month,
    'Personal Volume': r.personalVolume,
    'Qualifying Volume': r.qualifyingVolume,
    ...(r.downlineAuthorized ? { 'Downline Volume': r.downlineVolume } : {}),
  }));

  return (
    <div className="space-y-6">
      {/* Transparency & Verification Disclaimer */}
      <div className="bg-white border border-[#DCE6DF] rounded-xl p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
        <p className="text-xs text-[#3D5748] leading-relaxed">
          {language === 'bn'
            ? 'গুরুত্বপূর্ণ তথ্য: এই পোর্টালে প্রদর্শিত কোয়ালিফিকেশন ও ভলিউম তথ্য শুধুমাত্র অনুমোদিত অ্যাডমিন দ্বারা পরিচালিত হয়। প্রতিটি রেকর্ডে এটি অ্যাডমিন যাচাইকৃত নাকি ম্যানুয়ালি যুক্ত তা স্পষ্টভাবে উল্লেখ থাকে।'
            : 'Verification Transparency: This portal does not invent qualification rules or auto-certify official rank status. All volume records below are entered and maintained by authorized administrators and explicitly marked as either Admin Verified or Manually Entered.'}
        </p>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2EAE4] rounded-xl p-5">
          <div className="text-xs text-[#4A6355] mb-1">{t.dashboard.currentQual}</div>
          <div className="text-lg font-bold text-[#0B3B24]">
            {latest?.currentQualification || profile?.currentQualification || 'Member'}
          </div>
          <div className="mt-1.5 text-xs text-[#4A6355]">
            Next:{' '}
            <span className="font-semibold text-[#15803D]">
              {latest?.nextQualification || profile?.nextQualification || 'Senior Consultant'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E2EAE4] rounded-xl p-5">
          <div className="text-xs text-[#4A6355] mb-1">{t.dashboard.personalVol}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0B3B24]">
            {(latest?.personalVolume ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="mt-1.5 text-xs text-[#4A6355] font-mono">
            {latest ? `Month ${latest.month}` : 'No record yet'}
          </div>
        </div>

        <div className="bg-white border border-[#E2EAE4] rounded-xl p-5">
          <div className="text-xs text-[#4A6355] mb-1">{t.dashboard.qualifyingVol}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D]">
            {(latest?.qualifyingVolume ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="mt-1.5">
            {latest ? (
              <StatusLabel
                status={
                  latest.verificationStatus === 'verified'
                    ? t.dashboard.verifiedBadge
                    : t.dashboard.manualBadge
                }
              />
            ) : (
              <span className="text-xs text-[#6B8274]">Awaiting admin update</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E2EAE4] rounded-xl p-5">
          <div className="text-xs text-[#4A6355] mb-1">{t.dashboard.downlineVol}</div>
          {latest?.downlineAuthorized ? (
            <>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0B3B24]">
                {latest.downlineVolume.toLocaleString('en-IN')}
              </div>
              <div className="mt-1.5 text-xs text-[#15803D]">Authorized Data</div>
            </>
          ) : (
            <>
              <div className="text-lg font-semibold text-[#6B8274]">Not Authorized</div>
              <div className="mt-1.5 text-xs text-[#6B8274]">
                Visible only when authorized by admin
              </div>
            </>
          )}
        </div>
      </div>

      {/* Progress Bar & Monthly Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E2EAE4] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-base font-bold text-[#0B3B24]">
                Target Milestone Progress
              </h3>
              <span className="text-sm font-bold font-mono tabular-nums text-[#15803D]">
                {pct}%
              </span>
            </div>
            <p className="text-xs text-[#4A6355] mb-5">
              Qualifying Volume against admin-configured target for{' '}
              <strong>{latest?.nextQualification || profile?.nextQualification}</strong>
            </p>

            <div className="w-full h-3 bg-[#EAF2EC] rounded-full overflow-hidden mb-3">
              <div
                className="h-full bg-[#15803D] rounded-full transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#3D5748]">
              <span>{currentQv.toLocaleString('en-IN')} VP</span>
              <span>Target: {targetVol.toLocaleString('en-IN')} VP</span>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#EDF2EE] space-y-2 text-xs text-[#4A6355]">
            <div className="flex items-center justify-between">
              <span>Latest Verification State</span>
              {latest ? (
                <StatusLabel
                  status={
                    latest.verificationStatus === 'verified'
                      ? t.dashboard.verifiedBadge
                      : t.dashboard.manualBadge
                  }
                />
              ) : (
                <span>—</span>
              )}
            </div>
            {latest?.notes && (
              <p className="text-xs text-[#3D5748] pt-1">
                <strong>Admin Note:</strong> {latest.notes}
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2EAE4] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-[#0B3B24]">{t.dashboard.monthlyPerf}</h3>
            <span className="text-xs text-[#4A6355] font-mono">Volume Points (VP)</span>
          </div>

          {chartData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-sm text-[#4A6355]">
              No monthly volume records available yet. Contact your administrator to record your
              monthly qualification progress.
            </div>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EDE7" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#4A6355' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#4A6355' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DCE6DF',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Personal Volume" fill="#15803D" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Qualifying Volume" fill="#0B3B24" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Achievement & Monthly History */}
      <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2EAE4] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0B3B24]">Monthly Record & Achievement History</h3>
          <span className="text-xs text-[#4A6355] font-mono tabular-nums">
            {records.length} record(s)
          </span>
        </div>
        {records.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4A6355]">No qualification history yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4">Qualification Level</th>
                  <th className="py-3 px-4 text-right">Personal Vol</th>
                  <th className="py-3 px-4 text-right">Qualifying Vol</th>
                  <th className="py-3 px-4 text-right">Downline Vol</th>
                  <th className="py-3 px-4">Data Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE] text-sm">
                {[...records].reverse().map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAFDFB]">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B3B24]">
                      {r.month}
                      {r.isDemo && (
                        <span className="ml-1.5 text-[11px] font-normal text-[#B45309]">· Demo</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span className="font-semibold text-[#0B3B24]">{r.currentQualification}</span>
                      <span className="text-[#6B8274]"> → {r.nextQualification}</span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                      {r.personalVolume.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-[#15803D]">
                      {r.qualifyingVolume.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#4A6355]">
                      {r.downlineAuthorized ? r.downlineVolume.toLocaleString('en-IN') : 'Restricted'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusLabel
                        status={
                          r.verificationStatus === 'verified'
                            ? t.dashboard.verifiedBadge
                            : t.dashboard.manualBadge
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Admin-Maintained Requirements Reference */}
      <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2EAE4] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#15803D]" />
          <h3 className="text-sm font-bold text-[#0B3B24]">
            Admin-Maintained Qualification Requirements Guide
          </h3>
        </div>
        <div className="divide-y divide-[#EDF2EE]">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-bold text-[#0B3B24]">
                  {language === 'bn' && rule.levelNameBn ? rule.levelNameBn : rule.levelName}
                  <span className="ml-2 text-xs font-normal text-[#4A6355]">
                    · {rule.timeframeLabel}
                  </span>
                </div>
                <p className="text-xs text-[#4A6355] mt-1 max-w-2xl leading-relaxed">
                  {language === 'bn' && rule.requirementsSummaryBn
                    ? rule.requirementsSummaryBn
                    : rule.requirementsSummary}
                </p>
              </div>
              <div className="text-sm font-bold font-mono tabular-nums text-[#15803D] whitespace-nowrap">
                {rule.requiredVolume.toLocaleString('en-IN')} VP
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
