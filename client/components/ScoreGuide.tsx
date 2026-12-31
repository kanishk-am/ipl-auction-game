export const scoreRows = [
  ['xiQuality', 'Playing XI', 25, 'Role-adjusted player ratings and filled positions'],
  ['batting', 'Batting order', 15, 'Batting strength and fit at each position'],
  ['bowlingBonus', 'Bowling', 15, 'Pace, spin, quality and coverage of five bowling options'],
  ['fielding', 'Fielding', 8, 'XI fielding ratings and specialist keeper cover'],
  ['roleBalance', 'Balance', 10, 'Role mix, all-rounders and natural positions'],
  ['benchDepth', 'Bench', 7, 'Average rating across five slots, counting empty slots as zero'],
  ['squadDepth', 'Full squad', 5, 'Average rating of every purchased and retained player'],
  ['captaincy', 'Captain', 7, '70% overall rating, 20% fielding and 10% position fit'],
  ['wkBonus', 'Wicketkeeper', 5, 'Fielding rating of the selected specialist keeper'],
  ['valueBonus', 'Value', 3, 'Squad rating per crore spent, divided by 350'],
] as const;

export function ScoreGuide() {
  return (
    <ul className="mt-2 space-y-1.5">
      {scoreRows.map(([key, title, max, detail]) => (
        <li key={key}><strong>{title} ({max} pts)</strong> — {detail}</li>
      ))}
      <li>Complete legal XIs rank first, then total points, remaining purse and total squad rating. Teams still tied share the rank.</li>
    </ul>
  );
}
