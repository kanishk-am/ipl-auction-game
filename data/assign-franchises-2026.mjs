import fs from 'node:fs';
import path from 'node:path';

// Accurate 2025-2026 IPL Franchise Squad Mapping (each player appears in at most ONE team)
const FRANCHISE_ROSTERS_2026 = {
  csk: [
    'Ruturaj Gaikwad', 'MS Dhoni', 'Ravindra Jadeja', 'Shivam Dube', 'Matheesha Pathirana',
    'Devon Conway', 'Rahul Tripathi', 'Rachin Ravindra', 'Ravichandran Ashwin', 'Khaleel Ahmed',
    'Noor Ahmad', 'Vijay Shankar', 'Deepak Hooda', 'Anshul Kamboj', 'Shaik Rasheed',
    'Kamlesh Nagarkoti', 'Dewald Brevis', 'Urvil Patel', 'Rahul Chahar',
  ],
  mi: [
    'Hardik Pandya', 'Jasprit Bumrah', 'Suryakumar Yadav', 'Rohit Sharma', 'Tilak Varma',
    'Trent Boult', 'Naman Dhir', 'Robin Minz', 'Deepak Chahar', 'Allah Ghazanfar',
    'Will Jacks', 'Ryan Rickelton', 'Mitchell Santner', 'Reece Topley', 'Piyush Chawla',
  ],
  rcb: [
    'Virat Kohli', 'Rajat Patidar', 'Yash Dayal', 'Liam Livingstone', 'Phil Salt',
    'Jitesh Sharma', 'Josh Hazlewood', 'Rasikh Salam', 'Suyash Sharma', 'Bhuvneshwar Kumar',
    'Krunal Pandya', 'Swapnil Singh', 'Tim David', 'Romario Shepherd', 'Jacob Bethell',
    'Manoj Bhandage', 'Swastik Chikara', 'Lungi Ngidi',
  ],
  kkr: [
    'Rinku Singh', 'Varun Chakravarthy', 'Sunil Narine', 'Andre Russell', 'Harshit Rana',
    'Ramandeep Singh', 'Venkatesh Iyer', 'Quinton de Kock', 'Rahmanullah Gurbaz', 'Anrich Nortje',
    'Angkrish Raghuvanshi', 'Vaibhav Arora', 'Mayank Markande', 'Rovman Powell', 'Manish Pandey',
    'Spencer Johnson', 'Ajinkya Rahane', 'Anukul Roy', 'Cameron Green',
  ],
  srh: [
    'Pat Cummins', 'Abhishek Sharma', 'Nitish Kumar Reddy', 'Heinrich Klaasen', 'Travis Head',
    'Mohammed Shami', 'Harshal Patel', 'Ishan Kishan', 'Adam Zampa', 'Simarjeet Singh',
    'Jaydev Unadkat', 'Umran Malik',
  ],
  rr: [
    'Sanju Samson', 'Yashasvi Jaiswal', 'Riyan Parag', 'Dhruv Jurel', 'Shimron Hetmyer',
    'Sandeep Sharma', 'Jofra Archer', 'Maheesh Theekshana', 'Wanindu Hasaranga', 'Akash Madhwal',
    'Kumar Kartikeya', 'Nitish Rana', 'Tushar Deshpande', 'Fazalhaq Farooqi', 'Kwena Maphaka',
  ],
  dc: [
    'Axar Patel', 'Kuldeep Yadav', 'Tristan Stubbs', 'Abishek Porel', 'KL Rahul',
    'Mitchell Starc', 'T Natarajan', 'Jake Fraser-McGurk', 'Harry Brook', 'Ashutosh Sharma',
    'Mohit Sharma', 'Faf du Plessis', 'Sameer Rizvi', 'Mukesh Kumar', 'Vipraj Nigam',
    'Prithvi Shaw',
  ],
  pbks: [
    'Shreyas Iyer', 'Arshdeep Singh', 'Yuzvendra Chahal', 'Shashank Singh', 'Prabhsimran Singh',
    'Marcus Stoinis', 'Glenn Maxwell', 'Nehal Wadhera', 'Harpreet Brar', 'Vishnu Vinod',
    'Vyshak Vijaykumar', 'Yash Thakur', 'Marco Jansen', 'Josh Inglis', 'Lockie Ferguson',
    'Azmatullah Omarzai', 'Priyansh Arya', 'Musheer Khan', 'Kuldeep Sen',
  ],
  gt: [
    'Rashid Khan', 'Shubman Gill', 'Sai Sudharsan', 'Rahul Tewatia', 'Shahrukh Khan',
    'Kagiso Rabada', 'Jos Buttler', 'Mohammed Siraj', 'Prasidh Krishna', 'Washington Sundar',
    'Sherfane Rutherford', 'Gerald Coetzee', 'R Sai Kishore', 'Anuj Rawat', 'Manav Suthar',
    'Ishant Sharma',
  ],
  lsg: [
    'Rishabh Pant', 'Nicholas Pooran', 'Mayank Yadav', 'Ravi Bishnoi', 'Mohsin Khan',
    'Ayush Badoni', 'Aiden Markram', 'David Miller', 'Mitchell Marsh', 'Avesh Khan',
    'Akash Deep', 'Abdul Samad', 'Shahbaz Ahmed', 'Arshin Kulkarni', 'Narayan Jagadeesan',
  ],
};

const playersPath = path.resolve('data/players.json');
const players = JSON.parse(fs.readFileSync(playersPath, 'utf8'));

const nameToFranchise = new Map();
const duplicates = [];
for (const [fid, names] of Object.entries(FRANCHISE_ROSTERS_2026)) {
  for (const name of names) {
    if (nameToFranchise.has(name)) {
      duplicates.push(`${name} (${nameToFranchise.get(name)} & ${fid})`);
    } else {
      nameToFranchise.set(name, fid);
    }
  }
}

if (duplicates.length > 0) {
  throw new Error(`Duplicate player assignments found: ${duplicates.join(', ')}`);
}

let assigned = 0;
for (const p of players) {
  const fid = nameToFranchise.get(p.name);
  if (fid) {
    p.franchiseId = fid;
    assigned++;
  } else {
    delete p.franchiseId;
  }
}

fs.writeFileSync(playersPath, JSON.stringify(players, null, 2), 'utf8');

const counts = {};
for (const p of players) {
  if (p.franchiseId) counts[p.franchiseId] = (counts[p.franchiseId] || 0) + 1;
}
console.log(`Assigned 2026 franchiseId to ${assigned}/${players.length} players (0 duplicates).`);
console.log('Per franchise:', counts);
