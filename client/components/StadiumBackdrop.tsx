import '../styles/stadium.css';

// Source photographs and their individual licenses are in /stadium/credits.txt.
const grounds = [
  'eden-gardens', 'ahmedabad', 'wankhede', 'melbourne', 'lords',
  'oval', 'dubai', 'newlands', 'sydney', 'gaddafi',
];

// Load one photo per visit. The daily rotation keeps the scene stable across navigation.
const day = Math.floor(Date.now() / 86_400_000);
const ground = grounds[day % grounds.length];
const equipment = day % 2
  ? ['lights', 'bat', 'red', 'white', 'cup']
  : ['lights', 'stumps', 'bails', 'red', 'helmet', 'gloves', 'cup'];

export function StadiumBackdrop() {
  return (
    <div className="stadium-art" aria-hidden="true">
      <div className="stadium-grounds">
        <img src={'/stadium/' + ground + '.webp'} alt="" decoding="async" fetchPriority="high" />
      </div>
      <div className="stadium-light" />
      <div className="stadium-equipment">
        {equipment.map(name => <div key={name} className={'stadium-kit kit-' + name} />)}
      </div>
    </div>
  );
}
