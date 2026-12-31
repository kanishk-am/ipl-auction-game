import fs from 'node:fs';
import path from 'node:path';

// Real IPL player roster (204 players) in authentic IPL auction set order.
const RAW_ROSTER = [
  // ================= MARQUEE SET (18) =================
  ['Virat Kohli', 'batter', 'Top Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 96, 28, 92, 95, 200, 'marquee'],
  ['Rohit Sharma', 'batter', 'Opener', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 94, 24, 86, 93, 200, 'marquee'],
  ['Jasprit Bumrah', 'bowler', 'Death Bowler', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 26, 97, 84, 96, 200, 'marquee'],
  ['Suryakumar Yadav', 'batter', 'Middle Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 94, 22, 90, 93, 200, 'marquee'],
  ['Hardik Pandya', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 88, 86, 90, 92, 200, 'marquee'],
  ['Rishabh Pant', 'wicketkeeper', 'WK Middle Order', 'domestic', 'India', 'Left-hand bat', 'None', 91, 12, 90, 92, 200, 'marquee'],
  ['KL Rahul', 'wicketkeeper', 'WK Opener', 'domestic', 'India', 'Right-hand bat', 'None', 90, 12, 89, 91, 200, 'marquee'],
  ['Shreyas Iyer', 'batter', 'Middle Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 89, 20, 88, 90, 200, 'marquee'],
  ['Ravindra Jadeja', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 84, 88, 96, 92, 200, 'marquee'],
  ['Shubman Gill', 'batter', 'Opener', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 92, 18, 88, 91, 200, 'marquee'],
  ['Rashid Khan', 'bowler', 'Leg Spinner', 'overseas', 'Afghanistan', 'Right-hand bat', 'Right-arm leg break', 62, 95, 92, 94, 200, 'marquee'],
  ['Pat Cummins', 'bowler', 'Express Pace', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm fast', 64, 92, 88, 91, 200, 'marquee'],
  ['Jos Buttler', 'wicketkeeper', 'WK Opener', 'overseas', 'England', 'Right-hand bat', 'None', 92, 10, 90, 92, 200, 'marquee'],
  ['Mitchell Starc', 'bowler', 'Express Pace', 'overseas', 'Australia', 'Left-hand bat', 'Left-arm fast', 45, 93, 84, 90, 200, 'marquee'],
  ['Andre Russell', 'allrounder', 'Pace All-Rounder', 'overseas', 'West Indies', 'Right-hand bat', 'Right-arm fast', 90, 84, 88, 91, 200, 'marquee'],
  ['Sunil Narine', 'allrounder', 'Spin All-Rounder', 'overseas', 'West Indies', 'Left-hand bat', 'Right-arm off break', 82, 92, 84, 91, 200, 'marquee'],
  ['Kagiso Rabada', 'bowler', 'Express Pace', 'overseas', 'South Africa', 'Left-hand bat', 'Right-arm fast', 36, 92, 85, 90, 200, 'marquee'],
  ['Heinrich Klaasen', 'wicketkeeper', 'WK Finisher', 'overseas', 'South Africa', 'Right-hand bat', 'None', 92, 12, 88, 91, 200, 'marquee'],

  // ================= CAPPED BATTERS (36) =================
  ['Yashasvi Jaiswal', 'batter', 'Opener', 'domestic', 'India', 'Left-hand bat', 'Right-arm leg break', 90, 20, 87, 89, 200, 'batter'],
  ['Ruturaj Gaikwad', 'batter', 'Opener', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 89, 18, 86, 88, 200, 'batter'],
  ['Tilak Varma', 'batter', 'Middle Order', 'domestic', 'India', 'Left-hand bat', 'Right-arm off break', 86, 35, 86, 86, 150, 'batter'],
  ['Rinku Singh', 'batter', 'Finisher', 'domestic', 'India', 'Left-hand bat', 'Right-arm off break', 87, 22, 88, 86, 150, 'batter'],
  ['Sai Sudharsan', 'batter', 'Top Order', 'domestic', 'India', 'Left-hand bat', 'Right-arm leg break', 86, 18, 85, 85, 150, 'batter'],
  ['Rajat Patidar', 'batter', 'Middle Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 85, 16, 84, 84, 150, 'batter'],
  ['Shivam Dube', 'batter', 'Finisher', 'domestic', 'India', 'Left-hand bat', 'Right-arm medium', 86, 58, 80, 85, 150, 'batter'],
  ['Ajinkya Rahane', 'batter', 'Top Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 82, 15, 88, 81, 150, 'batter'],
  ['Prithvi Shaw', 'batter', 'Opener', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 80, 14, 78, 79, 75, 'batter'],
  ['Shikhar Dhawan', 'batter', 'Opener', 'domestic', 'India', 'Left-hand bat', 'Right-arm off break', 84, 18, 84, 83, 150, 'batter'],
  ['Mayank Agarwal', 'batter', 'Opener', 'domestic', 'India', 'Right-hand bat', 'None', 79, 12, 84, 78, 100, 'batter'],
  ['Rahul Tripathi', 'batter', 'Top Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 81, 18, 85, 80, 100, 'batter'],
  ['Nitish Rana', 'batter', 'Middle Order', 'domestic', 'India', 'Left-hand bat', 'Right-arm off break', 82, 48, 82, 81, 100, 'batter'],
  ['Devdutt Padikkal', 'batter', 'Top Order', 'domestic', 'India', 'Left-hand bat', 'Right-arm off break', 80, 14, 82, 79, 100, 'batter'],
  ['Manish Pandey', 'batter', 'Middle Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 77, 15, 88, 77, 75, 'batter'],
  ['Sarfaraz Khan', 'batter', 'Middle Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 80, 18, 78, 78, 75, 'batter'],
  ['Deepak Hooda', 'batter', 'Middle Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 78, 45, 83, 77, 75, 'batter'],
  ['Shahrukh Khan', 'batter', 'Finisher', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 79, 32, 82, 78, 75, 'batter'],
  ['Abhishek Sharma', 'batter', 'Opener', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 88, 56, 84, 86, 150, 'batter'],
  ['Travis Head', 'batter', 'Opener', 'overseas', 'Australia', 'Left-hand bat', 'Right-arm off break', 91, 48, 86, 89, 200, 'batter'],
  ['Faf du Plessis', 'batter', 'Opener', 'overseas', 'South Africa', 'Right-hand bat', 'Right-arm leg break', 87, 18, 92, 86, 200, 'batter'],
  ['David Warner', 'batter', 'Opener', 'overseas', 'Australia', 'Left-hand bat', 'Right-arm leg break', 86, 14, 88, 85, 200, 'batter'],
  ['David Miller', 'batter', 'Finisher', 'overseas', 'South Africa', 'Left-hand bat', 'Right-arm off break', 87, 14, 90, 86, 150, 'batter'],
  ['Shimron Hetmyer', 'batter', 'Finisher', 'overseas', 'West Indies', 'Left-hand bat', 'None', 85, 10, 86, 84, 150, 'batter'],
  ['Tim David', 'batter', 'Finisher', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm off break', 84, 24, 86, 83, 150, 'batter'],
  ['Devon Conway', 'batter', 'Opener', 'overseas', 'New Zealand', 'Left-hand bat', 'Right-arm medium', 86, 14, 86, 85, 200, 'batter'],
  ['Kane Williamson', 'batter', 'Top Order', 'overseas', 'New Zealand', 'Right-hand bat', 'Right-arm off break', 85, 25, 86, 84, 200, 'batter'],
  ['Aiden Markram', 'batter', 'Middle Order', 'overseas', 'South Africa', 'Right-hand bat', 'Right-arm off break', 84, 52, 88, 84, 150, 'batter'],
  ['Tristan Stubbs', 'batter', 'Finisher', 'overseas', 'South Africa', 'Right-hand bat', 'Right-arm off break', 86, 35, 88, 85, 150, 'batter'],
  ['Jake Fraser-McGurk', 'batter', 'Opener', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm leg break', 85, 16, 86, 83, 150, 'batter'],
  ['Rovman Powell', 'batter', 'Finisher', 'overseas', 'West Indies', 'Right-hand bat', 'Right-arm medium', 82, 34, 86, 81, 150, 'batter'],
  ['Harry Brook', 'batter', 'Middle Order', 'overseas', 'England', 'Right-hand bat', 'Right-arm medium', 84, 18, 86, 83, 200, 'batter'],
  ['Steve Smith', 'batter', 'Top Order', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm leg break', 84, 28, 88, 83, 200, 'batter'],
  ['Sherfane Rutherford', 'batter', 'Finisher', 'overseas', 'West Indies', 'Left-hand bat', 'Right-arm fast-medium', 81, 35, 82, 80, 100, 'batter'],
  ['Dewald Brevis', 'batter', 'Middle Order', 'overseas', 'South Africa', 'Right-hand bat', 'Right-arm leg break', 80, 38, 84, 79, 75, 'batter'],
  ['Rilee Rossouw', 'batter', 'Top Order', 'overseas', 'South Africa', 'Left-hand bat', 'Right-arm off break', 80, 15, 82, 79, 100, 'batter'],

  // ================= CAPPED ALL-ROUNDERS (36) =================
  ['Axar Patel', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 80, 87, 88, 88, 200, 'allrounder'],
  ['Ravichandran Ashwin', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 68, 87, 80, 85, 200, 'allrounder'],
  ['Venkatesh Iyer', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Right-arm medium', 84, 62, 84, 83, 150, 'allrounder'],
  ['Washington Sundar', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Right-arm off break', 74, 82, 84, 82, 150, 'allrounder'],
  ['Krunal Pandya', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 74, 81, 86, 81, 150, 'allrounder'],
  ['Shardul Thakur', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 66, 80, 80, 79, 150, 'allrounder'],
  ['Riyan Parag', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 84, 64, 86, 83, 150, 'allrounder'],
  ['Nitish Kumar Reddy', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 82, 74, 84, 82, 100, 'allrounder'],
  ['Harshal Patel', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 55, 85, 80, 82, 150, 'allrounder'],
  ['Rahul Tewatia', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Right-arm leg break', 80, 65, 82, 79, 100, 'allrounder'],
  ['Deepak Chahar', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 56, 84, 78, 81, 150, 'allrounder'],
  ['Vijay Shankar', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 74, 62, 82, 75, 75, 'allrounder'],
  ['Lalith Yadav', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 70, 68, 80, 73, 50, 'allrounder'],
  ['Shahbaz Ahmed', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 71, 76, 82, 76, 75, 'allrounder'],
  ['Rishi Dhawan', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 66, 74, 78, 73, 50, 'allrounder'],
  ['Harpreet Brar', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 64, 79, 80, 76, 75, 'allrounder'],
  ['Ramandeep Singh', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 78, 66, 88, 77, 75, 'allrounder'],
  ['Anukul Roy', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 66, 74, 84, 73, 50, 'allrounder'],
  ['Glenn Maxwell', 'allrounder', 'Spin All-Rounder', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm off break', 88, 76, 92, 87, 200, 'allrounder'],
  ['Liam Livingstone', 'allrounder', 'Spin All-Rounder', 'overseas', 'England', 'Right-hand bat', 'Right-arm leg break', 85, 74, 88, 84, 200, 'allrounder'],
  ['Sam Curran', 'allrounder', 'Pace All-Rounder', 'overseas', 'England', 'Left-hand bat', 'Left-arm fast-medium', 78, 84, 86, 85, 200, 'allrounder'],
  ['Cameron Green', 'allrounder', 'Pace All-Rounder', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm fast-medium', 84, 80, 88, 85, 200, 'allrounder'],
  ['Marcus Stoinis', 'allrounder', 'Pace All-Rounder', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm medium', 84, 76, 86, 84, 200, 'allrounder'],
  ['Mitchell Marsh', 'allrounder', 'Pace All-Rounder', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm medium', 85, 74, 84, 83, 200, 'allrounder'],
  ['Ben Stokes', 'allrounder', 'Pace All-Rounder', 'overseas', 'England', 'Left-hand bat', 'Right-arm fast-medium', 85, 80, 90, 86, 200, 'allrounder'],
  ['Moeen Ali', 'allrounder', 'Spin All-Rounder', 'overseas', 'England', 'Left-hand bat', 'Right-arm off break', 80, 78, 84, 81, 150, 'allrounder'],
  ['Will Jacks', 'allrounder', 'Spin All-Rounder', 'overseas', 'England', 'Right-hand bat', 'Right-arm off break', 84, 72, 85, 82, 150, 'allrounder'],
  ['Rachin Ravindra', 'allrounder', 'Spin All-Rounder', 'overseas', 'New Zealand', 'Left-hand bat', 'Slow left-arm orthodox', 83, 72, 86, 82, 150, 'allrounder'],
  ['Daryl Mitchell', 'allrounder', 'Pace All-Rounder', 'overseas', 'New Zealand', 'Right-hand bat', 'Right-arm medium', 83, 66, 84, 81, 150, 'allrounder'],
  ['Marco Jansen', 'allrounder', 'Pace All-Rounder', 'overseas', 'South Africa', 'Right-hand bat', 'Left-arm fast', 70, 84, 84, 82, 150, 'allrounder'],
  ['Mitchell Santner', 'allrounder', 'Spin All-Rounder', 'overseas', 'New Zealand', 'Left-hand bat', 'Slow left-arm orthodox', 70, 84, 88, 82, 150, 'allrounder'],
  ['Wanindu Hasaranga', 'allrounder', 'Spin All-Rounder', 'overseas', 'Sri Lanka', 'Right-hand bat', 'Right-arm leg break', 68, 88, 86, 84, 200, 'allrounder'],
  ['Jason Holder', 'allrounder', 'Pace All-Rounder', 'overseas', 'West Indies', 'Right-hand bat', 'Right-arm fast-medium', 72, 81, 84, 80, 150, 'allrounder'],
  ['Romario Shepherd', 'allrounder', 'Pace All-Rounder', 'overseas', 'West Indies', 'Right-hand bat', 'Right-arm fast-medium', 76, 78, 82, 79, 100, 'allrounder'],
  ['Azmatullah Omarzai', 'allrounder', 'Pace All-Rounder', 'overseas', 'Afghanistan', 'Right-hand bat', 'Right-arm fast-medium', 76, 78, 82, 79, 100, 'allrounder'],
  ['Mohammad Nabi', 'allrounder', 'Spin All-Rounder', 'overseas', 'Afghanistan', 'Right-hand bat', 'Right-arm off break', 76, 81, 84, 80, 100, 'allrounder'],

  // ================= CAPPED WICKETKEEPERS (24) =================
  ['MS Dhoni', 'wicketkeeper', 'WK Finisher', 'domestic', 'India', 'Right-hand bat', 'None', 86, 10, 95, 89, 200, 'wicketkeeper'],
  ['Sanju Samson', 'wicketkeeper', 'WK Opener', 'domestic', 'India', 'Right-hand bat', 'None', 88, 10, 88, 88, 200, 'wicketkeeper'],
  ['Ishan Kishan', 'wicketkeeper', 'WK Opener', 'domestic', 'India', 'Left-hand bat', 'None', 86, 10, 86, 85, 200, 'wicketkeeper'],
  ['Jitesh Sharma', 'wicketkeeper', 'WK Finisher', 'domestic', 'India', 'Right-hand bat', 'None', 82, 10, 86, 81, 100, 'wicketkeeper'],
  ['Dhruv Jurel', 'wicketkeeper', 'WK Middle Order', 'domestic', 'India', 'Right-hand bat', 'None', 82, 10, 88, 82, 100, 'wicketkeeper'],
  ['Dinesh Karthik', 'wicketkeeper', 'WK Finisher', 'domestic', 'India', 'Right-hand bat', 'None', 82, 10, 86, 81, 100, 'wicketkeeper'],
  ['Wriddhiman Saha', 'wicketkeeper', 'WK Opener', 'domestic', 'India', 'Right-hand bat', 'None', 76, 10, 90, 78, 75, 'wicketkeeper'],
  ['Prabhsimran Singh', 'wicketkeeper', 'WK Opener', 'domestic', 'India', 'Right-hand bat', 'None', 81, 10, 82, 79, 75, 'wicketkeeper'],
  ['Anuj Rawat', 'wicketkeeper', 'WK Middle Order', 'domestic', 'India', 'Left-hand bat', 'None', 75, 10, 82, 74, 50, 'wicketkeeper'],
  ['KS Bharat', 'wicketkeeper', 'WK Middle Order', 'domestic', 'India', 'Right-hand bat', 'None', 73, 10, 86, 74, 50, 'wicketkeeper'],
  ['Narayan Jagadeesan', 'wicketkeeper', 'WK Opener', 'domestic', 'India', 'Right-hand bat', 'None', 75, 10, 84, 74, 50, 'wicketkeeper'],
  ['Vishnu Vinod', 'wicketkeeper', 'WK Middle Order', 'domestic', 'India', 'Right-hand bat', 'None', 74, 10, 80, 73, 50, 'wicketkeeper'],
  ['Abishek Porel', 'wicketkeeper', 'WK Middle Order', 'domestic', 'India', 'Left-hand bat', 'None', 79, 10, 84, 78, 75, 'wicketkeeper'],
  ['Nicholas Pooran', 'wicketkeeper', 'WK Middle Order', 'overseas', 'West Indies', 'Left-hand bat', 'None', 91, 10, 88, 90, 200, 'wicketkeeper'],
  ['Quinton de Kock', 'wicketkeeper', 'WK Opener', 'overseas', 'South Africa', 'Left-hand bat', 'None', 88, 10, 90, 88, 200, 'wicketkeeper'],
  ['Phil Salt', 'wicketkeeper', 'WK Opener', 'overseas', 'England', 'Right-hand bat', 'None', 88, 10, 86, 87, 200, 'wicketkeeper'],
  ['Jonny Bairstow', 'wicketkeeper', 'WK Opener', 'overseas', 'England', 'Right-hand bat', 'None', 86, 10, 84, 84, 200, 'wicketkeeper'],
  ['Rahmanullah Gurbaz', 'wicketkeeper', 'WK Opener', 'overseas', 'Afghanistan', 'Right-hand bat', 'None', 83, 10, 84, 82, 150, 'wicketkeeper'],
  ['Josh Inglis', 'wicketkeeper', 'WK Middle Order', 'overseas', 'Australia', 'Right-hand bat', 'None', 83, 10, 88, 82, 150, 'wicketkeeper'],
  ['Ryan Rickelton', 'wicketkeeper', 'WK Opener', 'overseas', 'South Africa', 'Left-hand bat', 'None', 82, 10, 85, 81, 100, 'wicketkeeper'],
  ['Matthew Wade', 'wicketkeeper', 'WK Finisher', 'overseas', 'Australia', 'Left-hand bat', 'None', 78, 10, 85, 78, 100, 'wicketkeeper'],
  ['Kusal Mendis', 'wicketkeeper', 'WK Opener', 'overseas', 'Sri Lanka', 'Right-hand bat', 'None', 80, 10, 84, 79, 75, 'wicketkeeper'],
  ['Shai Hope', 'wicketkeeper', 'WK Middle Order', 'overseas', 'West Indies', 'Right-hand bat', 'None', 81, 10, 86, 80, 100, 'wicketkeeper'],
  ['Alex Carey', 'wicketkeeper', 'WK Middle Order', 'overseas', 'Australia', 'Left-hand bat', 'None', 79, 10, 88, 79, 100, 'wicketkeeper'],

  // ================= CAPPED BOWLERS (48) =================
  ['Mohammed Shami', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 30, 92, 78, 89, 200, 'bowler'],
  ['Arshdeep Singh', 'bowler', 'Death Bowler', 'domestic', 'India', 'Left-hand bat', 'Left-arm fast-medium', 24, 90, 80, 88, 200, 'bowler'],
  ['Mohammed Siraj', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 24, 88, 82, 87, 200, 'bowler'],
  ['Kuldeep Yadav', 'bowler', 'Wrist Spinner', 'domestic', 'India', 'Left-hand bat', 'Left-arm wrist spin', 28, 90, 78, 88, 200, 'bowler'],
  ['Yuzvendra Chahal', 'bowler', 'Leg Spinner', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 18, 89, 76, 87, 200, 'bowler'],
  ['Varun Chakravarthy', 'bowler', 'Mystery Spin', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 18, 89, 76, 87, 200, 'bowler'],
  ['Ravi Bishnoi', 'bowler', 'Leg Spinner', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 22, 86, 86, 85, 150, 'bowler'],
  ['Bhuvneshwar Kumar', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 42, 86, 80, 84, 200, 'bowler'],
  ['T Natarajan', 'bowler', 'Death Bowler', 'domestic', 'India', 'Left-hand bat', 'Left-arm fast-medium', 16, 85, 76, 83, 150, 'bowler'],
  ['Avesh Khan', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 22, 83, 76, 81, 150, 'bowler'],
  ['Khaleel Ahmed', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Left-arm fast-medium', 18, 83, 76, 81, 150, 'bowler'],
  ['Mukesh Kumar', 'bowler', 'Death Bowler', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 20, 82, 76, 80, 100, 'bowler'],
  ['Prasidh Krishna', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 20, 84, 76, 82, 150, 'bowler'],
  ['Umesh Yadav', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 32, 80, 76, 78, 100, 'bowler'],
  ['Ishant Sharma', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 22, 80, 76, 78, 75, 'bowler'],
  ['Mohit Sharma', 'bowler', 'Death Bowler', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 20, 82, 76, 80, 100, 'bowler'],
  ['Sandeep Sharma', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 20, 84, 78, 82, 100, 'bowler'],
  ['Jaydev Unadkat', 'bowler', 'Left-Arm Pace', 'domestic', 'India', 'Right-hand bat', 'Left-arm fast-medium', 28, 79, 78, 77, 75, 'bowler'],
  ['Shivam Mavi', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 34, 77, 80, 76, 75, 'bowler'],
  ['Kamlesh Nagarkoti', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 28, 76, 82, 75, 50, 'bowler'],
  ['Umran Malik', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 18, 81, 76, 79, 100, 'bowler'],
  ['Chetan Sakariya', 'bowler', 'Left-Arm Pace', 'domestic', 'India', 'Left-hand bat', 'Left-arm fast-medium', 22, 78, 78, 76, 75, 'bowler'],
  ['Kuldeep Sen', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 18, 78, 76, 76, 75, 'bowler'],
  ['Rahul Chahar', 'bowler', 'Leg Spinner', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 24, 80, 78, 78, 100, 'bowler'],
  ['Mayank Markande', 'bowler', 'Leg Spinner', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 24, 79, 76, 77, 75, 'bowler'],
  ['Piyush Chawla', 'bowler', 'Leg Spinner', 'domestic', 'India', 'Left-hand bat', 'Right-arm leg break', 38, 81, 74, 79, 75, 'bowler'],
  ['Amit Mishra', 'bowler', 'Leg Spinner', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 30, 79, 72, 77, 75, 'bowler'],
  ['R Sai Kishore', 'bowler', 'Left-Arm Spin', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 30, 82, 80, 80, 75, 'bowler'],
  ['Trent Boult', 'bowler', 'Swing / Seam', 'overseas', 'New Zealand', 'Right-hand bat', 'Left-arm fast-medium', 28, 91, 84, 89, 200, 'bowler'],
  ['Josh Hazlewood', 'bowler', 'Swing / Seam', 'overseas', 'Australia', 'Left-hand bat', 'Right-arm fast-medium', 24, 91, 82, 89, 200, 'bowler'],
  ['Jofra Archer', 'bowler', 'Express Pace', 'overseas', 'England', 'Right-hand bat', 'Right-arm fast', 36, 90, 84, 88, 200, 'bowler'],
  ['Matheesha Pathirana', 'bowler', 'Death Bowler', 'overseas', 'Sri Lanka', 'Right-hand bat', 'Right-arm fast', 16, 89, 78, 87, 200, 'bowler'],
  ['Anrich Nortje', 'bowler', 'Express Pace', 'overseas', 'South Africa', 'Right-hand bat', 'Right-arm fast', 20, 87, 78, 85, 200, 'bowler'],
  ['Lockie Ferguson', 'bowler', 'Express Pace', 'overseas', 'New Zealand', 'Right-hand bat', 'Right-arm fast', 24, 86, 80, 84, 200, 'bowler'],
  ['Mark Wood', 'bowler', 'Express Pace', 'overseas', 'England', 'Right-hand bat', 'Right-arm fast', 28, 87, 80, 85, 200, 'bowler'],
  ['Shaheen Afridi', 'bowler', 'Left-Arm Pace', 'overseas', 'New Zealand', 'Left-hand bat', 'Left-arm fast', 32, 89, 80, 87, 200, 'bowler'],
  ['Noor Ahmad', 'bowler', 'Wrist Spinner', 'overseas', 'Afghanistan', 'Right-hand bat', 'Left-arm wrist spin', 22, 87, 80, 85, 150, 'bowler'],
  ['Maheesh Theekshana', 'bowler', 'Off Spinner', 'overseas', 'Sri Lanka', 'Right-hand bat', 'Right-arm off break', 22, 85, 78, 83, 150, 'bowler'],
  ['Adam Zampa', 'bowler', 'Leg Spinner', 'overseas', 'Australia', 'Right-hand bat', 'Right-arm leg break', 20, 86, 78, 84, 150, 'bowler'],
  ['Alzarri Joseph', 'bowler', 'Express Pace', 'overseas', 'West Indies', 'Right-hand bat', 'Right-arm fast', 30, 83, 80, 81, 150, 'bowler'],
  ['Gerald Coetzee', 'bowler', 'Express Pace', 'overseas', 'South Africa', 'Right-hand bat', 'Right-arm fast', 34, 84, 82, 82, 150, 'bowler'],
  ['Spencer Johnson', 'bowler', 'Left-Arm Pace', 'overseas', 'Australia', 'Left-hand bat', 'Left-arm fast', 20, 82, 78, 80, 150, 'bowler'],
  ['Mustafizur Rahman', 'bowler', 'Death Bowler', 'overseas', 'Bangladesh', 'Left-hand bat', 'Left-arm fast-medium', 20, 85, 76, 83, 150, 'bowler'],
  ['Fazalhaq Farooqi', 'bowler', 'Swing / Seam', 'overseas', 'Afghanistan', 'Right-hand bat', 'Left-arm fast-medium', 18, 83, 76, 81, 100, 'bowler'],
  ['Naveen-ul-Haq', 'bowler', 'Death Bowler', 'overseas', 'Afghanistan', 'Right-hand bat', 'Right-arm medium', 22, 83, 78, 81, 100, 'bowler'],
  ['Lungi Ngidi', 'bowler', 'Swing / Seam', 'overseas', 'South Africa', 'Right-hand bat', 'Right-arm fast', 18, 82, 76, 80, 100, 'bowler'],
  ['Reece Topley', 'bowler', 'Left-Arm Pace', 'overseas', 'England', 'Right-hand bat', 'Left-arm fast-medium', 22, 82, 76, 80, 100, 'bowler'],
  ['Dilshan Madushanka', 'bowler', 'Left-Arm Pace', 'overseas', 'Sri Lanka', 'Right-hand bat', 'Left-arm fast-medium', 16, 81, 76, 79, 100, 'bowler'],

  // ================= UNCAPPED / EMERGING SET (42) =================
  ['Harshit Rana', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 40, 83, 80, 81, 40, 'emerging'],
  ['Mayank Yadav', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 18, 85, 78, 82, 40, 'emerging'],
  ['Yash Dayal', 'bowler', 'Left-Arm Pace', 'domestic', 'India', 'Left-hand bat', 'Left-arm fast-medium', 20, 81, 76, 79, 40, 'emerging'],
  ['Tushar Deshpande', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Left-hand bat', 'Right-arm medium', 22, 81, 76, 79, 40, 'emerging'],
  ['Vaibhav Arora', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 20, 80, 76, 78, 30, 'emerging'],
  ['Akash Madhwal', 'bowler', 'Death Bowler', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 18, 80, 76, 78, 30, 'emerging'],
  ['Mohsin Khan', 'bowler', 'Left-Arm Pace', 'domestic', 'India', 'Left-hand bat', 'Left-arm fast-medium', 22, 82, 76, 80, 40, 'emerging'],
  ['Yash Thakur', 'bowler', 'Death Bowler', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 18, 79, 76, 77, 30, 'emerging'],
  ['Rasikh Salam', 'bowler', 'Death Bowler', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 24, 79, 78, 77, 30, 'emerging'],
  ['Kartik Tyagi', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast', 22, 77, 78, 75, 30, 'emerging'],
  ['Simarjeet Singh', 'bowler', 'Express Pace', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 22, 78, 76, 76, 30, 'emerging'],
  ['Akash Deep', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 26, 81, 78, 79, 40, 'emerging'],
  ['Vidwath Kaverappa', 'bowler', 'Swing / Seam', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 18, 77, 76, 75, 20, 'emerging'],
  ['Vyshak Vijaykumar', 'bowler', 'Death Bowler', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 20, 78, 76, 76, 30, 'emerging'],
  ['Suyash Sharma', 'bowler', 'Leg Spinner', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 14, 80, 76, 78, 30, 'emerging'],
  ['Manav Suthar', 'bowler', 'Left-Arm Spin', 'domestic', 'India', 'Left-hand bat', 'Slow left-arm orthodox', 36, 77, 78, 75, 20, 'emerging'],
  ['Kumar Kartikeya', 'bowler', 'Left-Arm Spin', 'domestic', 'India', 'Right-hand bat', 'Slow left-arm orthodox', 20, 77, 76, 75, 30, 'emerging'],
  ['Nehal Wadhera', 'batter', 'Middle Order', 'domestic', 'India', 'Left-hand bat', 'Right-arm leg break', 80, 25, 84, 78, 40, 'emerging'],
  ['Shashank Singh', 'batter', 'Finisher', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 83, 38, 84, 81, 40, 'emerging'],
  ['Ashutosh Sharma', 'batter', 'Finisher', 'domestic', 'India', 'Right-hand bat', 'None', 82, 16, 82, 80, 30, 'emerging'],
  ['Angkrish Raghuvanshi', 'batter', 'Top Order', 'domestic', 'India', 'Right-hand bat', 'Slow left-arm orthodox', 79, 20, 84, 78, 30, 'emerging'],
  ['Naman Dhir', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 78, 62, 82, 77, 30, 'emerging'],
  ['Ayush Badoni', 'batter', 'Middle Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 79, 36, 84, 78, 40, 'emerging'],
  ['Abdul Samad', 'batter', 'Finisher', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 78, 30, 84, 77, 40, 'emerging'],
  ['Sameer Rizvi', 'batter', 'Finisher', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 77, 25, 80, 75, 30, 'emerging'],
  ['Priyansh Arya', 'batter', 'Opener', 'domestic', 'India', 'Left-hand bat', 'None', 78, 12, 80, 76, 30, 'emerging'],
  ['Musheer Khan', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Slow left-arm orthodox', 76, 68, 82, 75, 30, 'emerging'],
  ['Arshin Kulkarni', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm medium', 75, 68, 82, 74, 20, 'emerging'],
  ['Swapnil Singh', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Slow left-arm orthodox', 64, 77, 80, 74, 30, 'emerging'],
  ['Manoj Bhandage', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Left-hand bat', 'Right-arm medium', 72, 68, 80, 73, 20, 'emerging'],
  ['Vipraj Nigam', 'allrounder', 'Spin All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 70, 76, 80, 74, 30, 'emerging'],
  ['Anshul Kamboj', 'allrounder', 'Pace All-Rounder', 'domestic', 'India', 'Right-hand bat', 'Right-arm fast-medium', 55, 78, 78, 74, 30, 'emerging'],
  ['Shaik Rasheed', 'batter', 'Top Order', 'domestic', 'India', 'Right-hand bat', 'Right-arm leg break', 75, 18, 84, 74, 20, 'emerging'],
  ['Urvil Patel', 'wicketkeeper', 'WK Opener', 'domestic', 'India', 'Right-hand bat', 'None', 76, 10, 82, 75, 30, 'emerging'],
  ['Kumar Kushagra', 'wicketkeeper', 'WK Middle Order', 'domestic', 'India', 'Right-hand bat', 'None', 75, 10, 82, 74, 30, 'emerging'],
  ['Robin Minz', 'wicketkeeper', 'WK Finisher', 'domestic', 'India', 'Left-hand bat', 'None', 75, 10, 80, 74, 30, 'emerging'],
  ['Luvnith Sisodia', 'wicketkeeper', 'WK Opener', 'domestic', 'India', 'Left-hand bat', 'None', 73, 10, 80, 72, 20, 'emerging'],
  ['Swastik Chikara', 'batter', 'Opener', 'domestic', 'India', 'Right-hand bat', 'Right-arm off break', 74, 15, 78, 73, 20, 'emerging'],
  ['Kwena Maphaka', 'bowler', 'Left-Arm Pace', 'overseas', 'South Africa', 'Left-hand bat', 'Left-arm fast', 18, 80, 80, 78, 75, 'emerging'],
  ['Allah Ghazanfar', 'bowler', 'Off Spinner', 'overseas', 'Afghanistan', 'Right-hand bat', 'Right-arm off break', 22, 82, 78, 79, 75, 'emerging'],
  ['Jacob Bethell', 'allrounder', 'Spin All-Rounder', 'overseas', 'England', 'Left-hand bat', 'Slow left-arm orthodox', 80, 68, 86, 79, 100, 'emerging'],
  ['Nuwan Thushara', 'bowler', 'Death Bowler', 'overseas', 'Sri Lanka', 'Right-hand bat', 'Right-arm fast-medium', 16, 81, 76, 78, 100, 'emerging'],
];

const COUNTRY_JERSEY = {
  India: { primary: '#1d4ed8', accent: '#f97316', code: 'IND' },
  Australia: { primary: '#ca8a04', accent: '#15803d', code: 'AUS' },
  England: { primary: '#1e3a8a', accent: '#dc2626', code: 'ENG' },
  'South Africa': { primary: '#15803d', accent: '#facc15', code: 'RSA' },
  'New Zealand': { primary: '#1e293b', accent: '#cbd5e1', code: 'NZ' },
  'West Indies': { primary: '#7f1d1d', accent: '#fbbf24', code: 'WI' },
  Afghanistan: { primary: '#0369a1', accent: '#ef4444', code: 'AFG' },
  'Sri Lanka': { primary: '#1e40af', accent: '#facc15', code: 'SL' },
  Bangladesh: { primary: '#065f46', accent: '#dc2626', code: 'BAN' },
};

function createNationalJerseySvg(id, name, country) {
  const palette = COUNTRY_JERSEY[country] ?? { primary: '#0f172a', accent: '#38bdf8', code: country.slice(0, 3).toUpperCase() };
  const parts = name.trim().split(/\s+/);
  const initials = parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.primary}" />
      <stop offset="100%" stop-color="#09111f" />
    </linearGradient>
  </defs>
  <rect width="200" height="200" fill="url(#bg)" />
  <circle cx="100" cy="70" r="34" fill="#e2e8f0" fill-opacity="0.92" />
  <path d="M40 198 C44 138 66 122 100 122 C134 122 156 138 160 198 Z" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="5" />
  <path d="M78 124 L100 144 L122 124" fill="none" stroke="${palette.accent}" stroke-width="5" stroke-linecap="round" />
  <text x="100" y="80" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="26" fill="#0f172a">${initials}</text>
  <rect x="64" y="160" width="72" height="22" rx="6" fill="rgba(0,0,0,0.45)" />
  <text x="100" y="176" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="13" fill="#ffffff" letter-spacing="1.5">${palette.code}</text>
</svg>`;
}

async function fetchWikiThumb(name) {
  // 1. Try direct summary first
  try {
    const slug = encodeURIComponent(name.replace(/ /g, '_'));
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
      headers: { 'User-Agent': 'IPLAuctionApp/1.0 (https://localhost)' },
    });
    if (res.ok) {
      const data = await res.json();
      const url = data?.thumbnail?.source;
      if (typeof url === 'string' && url.startsWith('https://')) {
        return url.split('?')[0];
      }
    }
  } catch {
    // fallback to search
  }

  // 2. Fallback to Wikipedia search API with "cricketer" disambiguation
  try {
    const q = encodeURIComponent(`${name} cricketer`);
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrlimit=2&prop=pageimages&pithumbsize=320&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'IPLAuctionApp/1.0 (https://localhost)' },
    });
    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data?.query?.pages ?? {});
      for (const page of pages) {
        if (page?.thumbnail?.source) {
          return page.thumbnail.source.split('?')[0];
        }
      }
    }
  } catch {
    // ignore
  }
  return undefined;
}

async function run() {
  const avatarDir = path.resolve('public/avatars');
  fs.mkdirSync(avatarDir, { recursive: true });

  const players = [];
  let wikiPhotoCount = 0;
  const batchSize = 12;

  for (let i = 0; i < RAW_ROSTER.length; i += batchSize) {
    const slice = RAW_ROSTER.slice(i, i + batchSize);
    const imgs = await Promise.all(slice.map((row) => fetchWikiThumb(row[0])));
    slice.forEach((row, idx) => {
      const num = i + idx + 1;
      const id = `ipl_${String(num).padStart(3, '0')}`;
      const [
        name, role, playerType, origin, country, battingStyle, bowlingStyle,
        battingRating, bowlingRating, fieldingRating, overallRating, basePrice, set,
      ] = row;

      let imageUrl = imgs[idx];
      if (imageUrl) {
        wikiPhotoCount++;
      } else {
        const svg = createNationalJerseySvg(id, name, country);
        fs.writeFileSync(path.join(avatarDir, `${id}.svg`), svg, 'utf8');
        imageUrl = `/avatars/${id}.svg`;
      }

      players.push({
        id,
        name,
        role,
        playerType,
        origin,
        country,
        battingStyle,
        bowlingStyle,
        battingRating,
        bowlingRating,
        fieldingRating,
        overallRating,
        basePrice,
        set,
        imageUrl,
      });
    });
  }

  const outPath = path.resolve('data/players.json');
  fs.writeFileSync(outPath, JSON.stringify(players, null, 2), 'utf8');
  console.log(`Generated ${players.length} IPL players -> ${outPath}`);
  console.log(`Wikipedia portraits: ${wikiPhotoCount}, National jersey SVG portraits: ${players.length - wikiPhotoCount}, Total with imageUrl: ${players.length}`);
}

run();
