import fs from 'node:fs';
import path from 'node:path';

// Deterministic generator for 180 completely fictional cricket players.
// Balance: ~33% overseas (60), ~67% domestic (120), plenty of wicketkeepers, realistic ratings.

const domesticFirst = [
  'Aarav', 'Vihaan', 'Reyansh', 'Kabir', 'Advait', 'Ishaan', 'Rudra', 'Arnav',
  'Karan', 'Nikhil', 'Siddharth', 'Pranav', 'Rohan', 'Tanmay', 'Harsh', 'Yash',
  'Aryan', 'Dhruv', 'Devansh', 'Varun', 'Shubh', 'Manav', 'Raghav', 'Omkar',
  'Chirag', 'Darshan', 'Gaurav', 'Jayant', 'Kunal', 'Mayank', 'Neeraj', 'Piyush',
  'Rajat', 'Samarth', 'Tejas', 'Utkarsh', 'Vikram', 'Zubin', 'Abhay', 'Bhavesh',
];

const domesticLast = [
  'Deshmukh', 'Kulkarni', 'Nair', 'Menon', 'Iyer', 'Subramanian', 'Patil', 'Joshi',
  'Gokhale', 'Sawant', 'Bhatt', 'Chauhan', 'Solanki', 'Rathore', 'Sengupta', 'Banerjee',
  'Dasgupta', 'Chatterjee', 'Mahajan', 'Sethi', 'Malhotra', 'Kapoor', 'Khanna', 'Bajaj',
  'Shukla', 'Tripathi', 'Tiwari', 'Verma', 'Yadav', 'Reddy', 'Rao', 'Naidu',
  'Shetty', 'Hegde', 'Kamath', 'Prabhu', 'Mistry', 'Panchal', 'Prajapati', 'Dubey',
];

const overseasProfiles = [
  { country: 'Australia', first: ['Liam', 'Noah', 'Cooper', 'Blake', 'Lachlan', 'Callum', 'Mitch', 'Toby'], last: ['Hawthorne', 'McAllister', 'Benson', 'Whitaker', 'Thorne', 'Cunningham', 'Fletcher', 'Barton'] },
  { country: 'England', first: ['Oliver', 'George', 'Harry', 'Jack', 'Alfie', 'Sam', 'Benji', 'Owen'], last: ['Whitfield', 'Pembroke', 'Aldridge', 'Hargreaves', 'Bramwell', 'Lancaster', 'Sutton', 'Grayson'] },
  { country: 'South Africa', first: ['Riaan', 'Kagiso', 'Jandre', 'Willem', 'Pieter', 'Danie', 'Thabo', 'Heinrich'], last: ['Van Der Berg', 'Botha', 'Mokoena', 'Pretorius', 'Ndlovu', 'Kemp', 'Oosthuizen', 'Bester'] },
  { country: 'New Zealand', first: ['Finn', 'Caleb', 'Hamish', 'Mason', 'Brodie', 'Keegan', 'Logan', 'Reid'], last: ['MacLeod', 'Kerridge', 'Ashford', 'Dunlop', 'Sinclair', 'Holloway', 'McBride', 'Dalton'] },
  { country: 'West Indies', first: ['Shamar', 'Keon', 'Devon', 'Rohan', 'Andre', 'Kemar', 'Jermaine', 'Tyson'], last: ['Campbell', 'Baptiste', 'Brathwaite', 'Alleyne', 'Gittens', 'Frederick', 'Hinds', 'Nurse'] },
  { country: 'Sri Lanka', first: ['Kasun', 'Dinesh', 'Nimal', 'Tharindu', 'Chaminda', 'Lakmal', 'Roshan', 'Sanath'], last: ['Perera', 'Jayawardena', 'Silva', 'Fernando', 'Ranatunga', 'Mendis', 'Gunasekara', 'Dissanayake'] },
  { country: 'Afghanistan', first: ['Rashan', 'Zabi', 'Farid', 'Hameed', 'Karim', 'Noor', 'Sami', 'Tariq'], last: ['Zazai', 'Ahmadi', 'Shinwari', 'Stanikzai', 'Kharoti', 'Noori', 'Hotak', 'Wafadar'] },
];

const batStyles = ['Right-hand bat', 'Left-hand bat'];
const fastBowls = ['Right-arm fast', 'Right-arm fast-medium', 'Left-arm fast', 'Left-arm fast-medium'];
const spinBowls = ['Right-arm off break', 'Right-arm leg break', 'Slow left-arm orthodox', 'Left-arm wrist spin'];

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const rand = seededRand(20270419);
const usedNames = new Set();

function pickName(origin) {
  if (origin === 'domestic') {
    for (let attempt = 0; attempt < 100; attempt++) {
      const f = domesticFirst[Math.floor(rand() * domesticFirst.length)];
      const l = domesticLast[Math.floor(rand() * domesticLast.length)];
      const name = `${f} ${l}`;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return { name, country: 'India' };
      }
    }
  } else {
    for (let attempt = 0; attempt < 100; attempt++) {
      const prof = overseasProfiles[Math.floor(rand() * overseasProfiles.length)];
      const f = prof.first[Math.floor(rand() * prof.first.length)];
      const l = prof.last[Math.floor(rand() * prof.last.length)];
      const name = `${f} ${l}`;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return { name, country: prof.country };
      }
    }
  }
  return { name: `Player ${usedNames.size + 1}`, country: origin === 'domestic' ? 'India' : 'Australia' };
}

function clamp(n, min = 1, max = 99) {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function makeRatings(role, tier) {
  // tier: 'marquee' | 'star' | 'solid' | 'emerging'
  const base =
    tier === 'marquee' ? 88 + rand() * 7 :
    tier === 'star' ? 80 + rand() * 8 :
    tier === 'solid' ? 71 + rand() * 9 :
    62 + rand() * 11;

  const overall = clamp(base, 60, 95);
  const fld = clamp(overall - 4 + rand() * 12, 55, 94);

  if (role === 'batter') {
    const bat = clamp(overall + 2 + rand() * 6, 65, 97);
    const bowl = clamp(18 + rand() * 32, 10, 56);
    return { battingRating: bat, bowlingRating: bowl, fieldingRating: fld, overallRating: overall };
  }
  if (role === 'bowler') {
    const bat = clamp(18 + rand() * 30, 12, 55);
    const bowl = clamp(overall + 2 + rand() * 6, 65, 97);
    return { battingRating: bat, bowlingRating: bowl, fieldingRating: fld, overallRating: overall };
  }
  if (role === 'wicketkeeper') {
    const bat = clamp(overall + 1 + rand() * 5, 62, 95);
    const bowl = clamp(8 + rand() * 14, 5, 25);
    const wkFld = clamp(overall + 2 + rand() * 6, 70, 96);
    return { battingRating: bat, bowlingRating: bowl, fieldingRating: wkFld, overallRating: overall };
  }
  // allrounder
  const bat = clamp(overall - 4 + rand() * 8, 58, 92);
  const bowl = clamp(overall - 4 + rand() * 8, 58, 92);
  return { battingRating: bat, bowlingRating: bowl, fieldingRating: fld, overallRating: overall };
}

function pickBasePrice(tier) {
  if (tier === 'marquee') return rand() < 0.7 ? 200 : 150;
  if (tier === 'star') return rand() < 0.5 ? 150 : 100;
  if (tier === 'solid') return [50, 75, 100][Math.floor(rand() * 3)];
  return [20, 30, 40, 50][Math.floor(rand() * 4)];
}

function makePlayer(idx, set, role, origin, tier) {
  const { name, country } = pickName(origin);
  const ratings = makeRatings(role, tier);
  const batStyle = batStyles[Math.floor(rand() * batStyles.length)];
  const bowlStyle =
    role === 'wicketkeeper'
      ? 'None'
      : role === 'batter'
        ? (rand() < 0.5 ? 'Right-arm off break' : 'None')
        : rand() < 0.58
          ? fastBowls[Math.floor(rand() * fastBowls.length)]
          : spinBowls[Math.floor(rand() * spinBowls.length)];

  return {
    id: `p${String(idx).padStart(3, '0')}`,
    name,
    role,
    origin,
    country,
    battingStyle: batStyle,
    bowlingStyle: bowlStyle,
    ...ratings,
    basePrice: pickBasePrice(tier),
    set,
  };
}

const players = [];
let idx = 1;

// Plan: 180 total players, 60 overseas (~33%), 120 domestic (~67%)
// 1. Marquee (16: 8 domestic, 8 overseas)
const marqueeRoles = [
  'batter', 'allrounder', 'bowler', 'wicketkeeper',
  'batter', 'allrounder', 'bowler', 'batter',
];
for (const r of marqueeRoles) players.push(makePlayer(idx++, 'marquee', r, 'domestic', 'marquee'));
for (const r of marqueeRoles) players.push(makePlayer(idx++, 'marquee', r, 'overseas', 'marquee'));

// 2. Batters (38: 25 domestic, 13 overseas)
for (let i = 0; i < 25; i++) players.push(makePlayer(idx++, 'batter', 'batter', 'domestic', i < 8 ? 'star' : 'solid'));
for (let i = 0; i < 13; i++) players.push(makePlayer(idx++, 'batter', 'batter', 'overseas', i < 5 ? 'star' : 'solid'));

// 3. All-rounders (34: 22 domestic, 12 overseas)
for (let i = 0; i < 22; i++) players.push(makePlayer(idx++, 'allrounder', 'allrounder', 'domestic', i < 7 ? 'star' : 'solid'));
for (let i = 0; i < 12; i++) players.push(makePlayer(idx++, 'allrounder', 'allrounder', 'overseas', i < 4 ? 'star' : 'solid'));

// 4. Wicketkeepers (22: 15 domestic, 7 overseas)
for (let i = 0; i < 15; i++) players.push(makePlayer(idx++, 'wicketkeeper', 'wicketkeeper', 'domestic', i < 5 ? 'star' : 'solid'));
for (let i = 0; i < 7; i++) players.push(makePlayer(idx++, 'wicketkeeper', 'wicketkeeper', 'overseas', i < 3 ? 'star' : 'solid'));

// 5. Bowlers (42: 28 domestic, 14 overseas)
for (let i = 0; i < 28; i++) players.push(makePlayer(idx++, 'bowler', 'bowler', 'domestic', i < 9 ? 'star' : 'solid'));
for (let i = 0; i < 14; i++) players.push(makePlayer(idx++, 'bowler', 'bowler', 'overseas', i < 5 ? 'star' : 'solid'));

// 6. Emerging (28: 22 domestic, 6 overseas)
const emRoles = ['batter', 'bowler', 'allrounder', 'wicketkeeper', 'batter', 'bowler'];
for (let i = 0; i < 22; i++) players.push(makePlayer(idx++, 'emerging', emRoles[i % emRoles.length], 'domestic', 'emerging'));
for (let i = 0; i < 6; i++) players.push(makePlayer(idx++, 'emerging', emRoles[i % emRoles.length], 'overseas', 'emerging'));

const outPath = path.resolve('data/players.json');
fs.writeFileSync(outPath, JSON.stringify(players, null, 2), 'utf8');
console.log(`Generated ${players.length} players -> ${outPath}`);
const osCount = players.filter((p) => p.origin === 'overseas').length;
const wkCount = players.filter((p) => p.role === 'wicketkeeper').length;
console.log(`Overseas: ${osCount} (${((osCount / players.length) * 100).toFixed(1)}%), Wicketkeepers: ${wkCount}`);
