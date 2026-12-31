import { motion } from 'framer-motion';
import { Award, Download, HelpCircle, RotateCcw, Share2, Trophy } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { APP_NAME, OWNER_NAME } from '../../shared/constants.js';
import { formatMoney } from '../../shared/rules.js';
import type { PrivateUserState, PublicRoomState } from '../../shared/types.js';
import { TeamEmblem } from '../components/TeamEmblem.js';
import { ScoreGuide, scoreRows } from '../components/ScoreGuide.js';

interface ResultsPageProps {
  room: PublicRoomState;
  me: PrivateUserState;
  onRestart: () => void;
  onNotify: (msg: string) => void;
  adSlot?: ReactNode;
}

export function ResultsPage({ room, me, onRestart, onNotify, adSlot }: ResultsPageProps) {
  const [showFormula, setShowFormula] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const scorecardHeading = useRef<HTMLHeadingElement>(null);
  const results = room.results;
  const meParticipant = room.participants.find((p) => p.id === me.participantId);
  const isHost = Boolean(meParticipant?.isHost);

  if (!results) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-slate-300">
        Calculating final results…
      </div>
    );
  }

  const winners = results.rankings.filter((r) => r.isWinner);
  const selected = results.rankings.find(r => r.teamId === selectedId) ?? results.rankings[0];
  const winnerTeams = winners
    .map((w) => room.teams.find((t) => t.id === w.teamId))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const myResult = results.rankings.find((r) => r.teamId === me.teamId) ?? results.rankings[0];
  const myTeam = room.teams.find((t) => t.id === myResult?.teamId);

  const generateResultCanvasBlob = async (): Promise<Blob | null> => {
    if (!myTeam || !myResult) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Background
    const grad = ctx.createLinearGradient(0, 0, 900, 600);
    grad.addColorStop(0, '#07111f');
    grad.addColorStop(1, '#102440');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 600);

    // Accent bar
    ctx.fillStyle = myTeam.primaryColor;
    ctx.fillRect(0, 0, 900, 14);

    ctx.fillStyle = '#a3e635';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(APP_NAME.toUpperCase(), 48, 66);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 46px sans-serif';
    ctx.fillText(`${myTeam.name} (${myTeam.shortCode})`, 48, 124);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 28px sans-serif';
    ctx.fillText(
      `Rank #${myResult.rank}  •  Score: ${myResult.score.total.toFixed(1)}  •  Purse Left: ${formatMoney(myResult.purseRemainingLakhs)}`,
      48,
      172,
    );

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('PLAYING XI', 48, 224);

    ctx.font = '500 17px sans-serif';
    myResult.lineup.playingXI.forEach((pid, idx) => {
      const p = pid ? room.playersById[pid] : null;
      const col = idx < 6 ? 48 : 470;
      const row = idx < 6 ? idx : idx - 6;
      const y = 262 + row * 40;
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${idx + 1}.`, col, y);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(p ? `${p.name} (${p.overallRating})` : '—', col + 34, y);
    });

    ctx.fillStyle = '#64748b';
    ctx.font = '500 16px sans-serif';
    ctx.fillText(`Room ${room.code}  •  Made by ${OWNER_NAME}`, 48, 558);

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  };

  const handleDownload = async () => {
    const blob = await generateResultCanvasBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${myTeam?.shortCode ?? 'team'}-result-${room.code}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    const shareText = `${myTeam?.name ?? 'My team'} finished #${myResult?.rank ?? '-'} with score ${myResult?.score.total.toFixed(1) ?? '-'} in ${APP_NAME}!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: APP_NAME, text: shareText });
        return;
      } catch {
        // fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      onNotify('Result summary copied to clipboard!');
    } catch {
      onNotify(shareText);
    }
  };

  const expPlayer = results.mostExpensiveBuy ? room.playersById[results.mostExpensiveBuy.playerId] : null;
  const expTeam = results.mostExpensiveBuy ? room.teams.find((t) => t.id === results.mostExpensiveBuy!.teamId) : null;
  const valPlayer = results.bestValueBuy ? room.playersById[results.bestValueBuy.playerId] : null;
  const valTeam = results.bestValueBuy ? room.teams.find((t) => t.id === results.bestValueBuy!.teamId) : null;

  return (
    <div className="results-edition mx-auto w-full max-w-6xl px-4 pb-12 pt-6">
      <div className="edition-mast"><strong>Auction results</strong><span>Room {room.code}</span></div>
      {/* Winner Banner */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="championship-banner"
      >
        <div className="champion-crests" aria-hidden="true">
          {winnerTeams.map(team => <TeamEmblem key={team.id} {...team} size={76} />)}
        </div>
        <div className="mt-2 text-xs font-bold uppercase tracking-widest text-amber-300">
          <Trophy size={17} className="mr-2 inline" />{winnerTeams.length > 1 ? 'Joint Champions!' : 'Champion'}
        </div>
        <h1 className="mt-1 font-display text-4xl font-black uppercase text-white sm:text-6xl">
          {winnerTeams.map((t) => t.name).join(' & ')}
        </h1>

        <div className="result-actions mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-lime-400 px-4 text-sm font-extrabold text-slate-950 hover:bg-lime-300"
          >
            <Download className="h-4 w-4" />
            Download Result Card
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-600 bg-[#091628] px-4 text-sm font-bold text-white hover:border-lime-400"
          >
            <Share2 className="h-4 w-4" />
            Share
          </button>
          <button
            type="button"
            onClick={() => setShowFormula((v) => !v)}
            aria-expanded={showFormula}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#091628] px-4 text-sm font-semibold text-slate-300 hover:border-sky-400"
          >
            <HelpCircle className="h-4 w-4" />
            How Scoring Works
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 text-sm font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <RotateCcw className="h-4 w-4" />
              New Auction
            </button>
          )}
        </div>
      </motion.div>

      {/* Formula Panel */}
      {showFormula && (
        <div className="mt-4 rounded-2xl border border-sky-500/40 bg-sky-950/35 p-4 text-sm text-slate-200">
          <h2 className="font-display text-xl font-bold uppercase text-sky-300">Scoring Formula</h2>
          <ScoreGuide />
        </div>
      )}

      {selected && (
        <section className="scorebook mt-5 p-4 sm:p-6">
          <h2 ref={scorecardHeading} tabIndex={-1} className="ledger-title">Franchise scorecard</h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select aria-label="Team scorecard" className="max-w-full rounded border border-slate-600 bg-slate-900 p-2 font-bold"
              value={selected.teamId} onChange={event => setSelectedId(event.target.value)}>
              {results.rankings.map(r => (
                <option key={r.teamId} value={r.teamId}>#{r.rank} {room.teams.find(t => t.id === r.teamId)?.name}</option>
              ))}
            </select>
            <strong className="font-mono text-2xl text-amber-300">{selected.score.total.toFixed(2)} / 100</strong>
          </div>
          <div key={selected.teamId} className="panel-enter mt-4 grid gap-5 sm:grid-cols-2">
            <dl>
              {scoreRows.map(([key, label, max]) => (
                <div key={key} className="flex justify-between border-b border-white/10 py-1.5 text-sm">
                  <dt>{label}<span className="point-track" aria-hidden="true"><i style={{width: `${Math.min(100, selected.score[key] * 100 / max)}%`}} /></span></dt>
                  <dd className="font-mono text-lime-300">{selected.score[key].toFixed(2)} / {max}</dd>
                </div>
              ))}
            </dl>
            <div>
              <h2 className="font-display text-lg font-bold uppercase">Playing XI</h2>
              <ol className="list-inside list-decimal text-sm leading-6 marker:font-mono marker:text-slate-400">
                {selected.lineup.playingXI.map((id, slot) => (
                  <li key={slot}>{id ? room.playersById[id]?.name : '—'}
                    {id && id === selected.lineup.captainId && <b className="ml-2 text-amber-300">C</b>}
                    {id && id === selected.lineup.wicketkeeperId && <b className="ml-2 text-sky-300">WK</b>}
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-sm text-slate-300">{selected.analysis.balanceExplanation}</p>
            </div>
          </div>
        </section>
      )}

      {/* Highlights */}
      <div className="buy-highlights mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {expPlayer && expTeam && results.mostExpensiveBuy && (
          <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-[#0f1f36] p-4">
            <Award className="h-8 w-8 shrink-0 text-amber-400" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Most Expensive Buy</div>
              <div className="text-base font-bold text-white">{expPlayer.name}</div>
              <div className="text-xs text-amber-300">
                {formatMoney(results.mostExpensiveBuy.priceLakhs)} · {expTeam.name}
              </div>
            </div>
          </div>
        )}
        {valPlayer && valTeam && results.bestValueBuy && (
          <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-[#0f1f36] p-4">
            <Award className="h-8 w-8 shrink-0 text-lime-400" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Best Value Buy</div>
              <div className="text-base font-bold text-white">{valPlayer.name}</div>
              <div className="text-xs text-lime-300">
                OVR {valPlayer.overallRating} for {formatMoney(results.bestValueBuy.priceLakhs)} · {valTeam.name}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Rankings Table */}
      <h2 className="ranking-title">Final standings</h2>
      <div className="standings overflow-x-auto rounded-2xl border border-slate-800 bg-[#0f1f36]">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="border-b border-slate-800 bg-[#091628] text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Team</th>
              <th className="px-4 py-3 text-right">XI</th>
              <th className="px-4 py-3 text-right">Score</th>
              <th className="px-4 py-3 text-right">Purse Left</th>
              <th className="px-4 py-3 text-right">Squad</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {results.rankings.map((r) => {
              const t = room.teams.find((x) => x.id === r.teamId);
              if (!t) return null;
              return (
                <tr key={r.teamId} className={r.isWinner ? 'bg-amber-950/20' : ''}>
                  <td className="px-4 py-3 font-mono font-bold text-amber-300 tabular-nums">
                    #{r.rank}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <TeamEmblem
                        emblem={t.emblem}
                        primaryColor={t.primaryColor}
                        secondaryColor={t.secondaryColor}
                        logoUrl={t.logoUrl}
                        name={t.name}
                        size={30}
                      />
                      <div>
                        <button type="button" className="standing-team font-bold text-white" aria-label={`View ${t.name} scorecard`}
                          onClick={() => { setSelectedId(t.id); scorecardHeading.current?.focus(); }}>
                          {t.name} ↗
                        </button>
                        <div className="text-xs text-slate-400">
                          {t.isBot ? 'CPU' : t.ownerNickname ?? ''}
                          {!r.score.validXI && ' · Incomplete XI'}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="XI" className="px-4 py-3 text-right text-slate-300 tabular-nums">{r.analysis.xiCount}/11</td>
                  <td data-label="Score" className="px-4 py-3 text-right font-display text-xl font-black text-lime-300 tabular-nums">
                    {r.score.total.toFixed(2)}
                  </td>
                  <td data-label="Purse left" className="px-4 py-3 text-right font-mono text-amber-300 tabular-nums">
                    {formatMoney(r.purseRemainingLakhs)}
                  </td>
                  <td data-label="Squad" className="px-4 py-3 text-right text-slate-300 tabular-nums">{t.squad.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {adSlot}
    </div>
  );
}
