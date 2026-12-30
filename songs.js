/* Famous tunes, all in the public domain. A note is name, octave and *beats (one beat if left out); r is a rest.
   Each part: [notes, chords, words]. A dash in the words carries the syllable over to the next note. */
const SONGS = [
  {id: 'twinkle', name: 'Twinkle, Twinkle, Little Star', by: 'Traditional', level: 'Easy', bpm: 100, bar: 4, parts: [
    ['C4 C4 G4 G4 A4 A4 G4*2 F4 F4 E4 E4 D4 D4 C4*2', 'C*4 F*2 C*2 F*2 C*2 G*2 C*2', 'Twin kle twin kle lit tle star How I won der what you are'],
    ['G4 G4 F4 F4 E4 E4 D4*2 G4 G4 F4 F4 E4 E4 D4*2', 'C*2 F*2 C*2 G*2 C*2 F*2 C*2 G*2', 'Up a bove the world so high Like a dia mond in the sky'],
    ['C4 C4 G4 G4 A4 A4 G4*2 F4 F4 E4 E4 D4 D4 C4*2', 'C*4 F*2 C*2 F*2 C*2 G*2 C*2', 'Twin kle twin kle lit tle star How I won der what you are']]},
  {id: 'jingle', name: 'Jingle Bells', by: 'James Pierpont, 1857', level: 'Easy', bpm: 112, bar: 4, parts: [
    ['E4 E4 E4*2 E4 E4 E4*2 E4 G4 C4*1.5 D4*.5 E4*4', 'C*4 C*4 C*4 C*4', 'Jin gle bells jin gle bells jin gle all the way'],
    ['F4 F4 F4*1.5 F4*.5 F4 E4 E4 E4*.5 E4*.5 E4 D4 D4 E4 D4*2 G4*2', 'F*4 C*4 D*4 G*4', 'Oh what fun it is to ride in a one horse o pen sleigh hey'],
    ['E4 E4 E4*2 E4 E4 E4*2 E4 G4 C4*1.5 D4*.5 E4*4', 'C*4 C*4 C*4 C*4', 'Jin gle bells jin gle bells jin gle all the way'],
    ['F4 F4 F4*1.5 F4*.5 F4 E4 E4 E4*.5 E4*.5 G4 G4 F4 D4 C4*4', 'F*4 C*4 G*4 C*4', 'Oh what fun it is to ride in a one horse o pen sleigh']]},
  {id: 'ode', name: 'Ode to Joy', by: 'Ludwig van Beethoven', level: 'Easy', bpm: 104, bar: 4, parts: [
    ['E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4*1.5 D4*.5 D4*2', 'C*4 G*4 C*4 G*4'],
    ['E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4*1.5 C4*.5 C4*2', 'C*4 G*4 C*4 G*2 C*2'],
    ['D4 D4 E4 C4 D4 E4*.5 F4*.5 E4 C4 D4 E4*.5 F4*.5 E4 D4 C4 D4 G3*2', 'G*4 G*4 G*4 D*2 G*2'],
    ['E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4*1.5 C4*.5 C4*2', 'C*4 G*4 C*4 G*2 C*2']]},
  {id: 'saints', name: 'When the Saints Go Marching In', by: 'Traditional spiritual', level: 'Easy', bpm: 116, bar: 4, parts: [
    ['r C4 E4 F4 G4*4 r C4 E4 F4 G4*4', 'C*4 C*4 C*4 C*4', 'Oh when the saints go march ing in'],
    ['r C4 E4 F4 G4*2 E4*2 C4*2 E4*2 D4*4', 'C*4 C*4 C*4 G*4', 'Oh when the saints go march ing in'],
    ['r E4 E4 D4 C4*3 C4 E4*2 G4 G4 F4*2', 'C*4 C*4 C*4 F*2', 'Oh I want to be in that num ber'],
    ['E4 F4 G4*2 E4*2 C4*2 D4*2 C4*4', 'F*2 C*4 G*4 C*4', 'When the saints go march ing in']]},
  {id: 'grace', name: 'Amazing Grace', by: 'Words by John Newton, 1779', level: 'Medium', bpm: 84, bar: 3, parts: [
    ['D4 G4*2 B4*.5 G4*.5 B4*2 A4 G4*2 E4 D4*2', 'r*1 G*3 G*3 C*3 G*2', 'A ma zing – grace how sweet the sound'],
    ['D4 G4*2 B4*.5 G4*.5 B4*2 A4 D5*5', 'r*1 G*3 G*3 D*5', 'That saved a – wretch like me'],
    ['B4 D5*2 B4*.5 G4*.5 B4*2 A4 G4*2 E4 D4*2', 'r*1 G*3 G*3 C*3 G*2', 'I once was – lost but now am found'],
    ['D4 G4*2 B4*.5 G4*.5 B4*2 A4 G4*5', 'r*1 G*3 D*3 G*5', 'Was blind but – now I see']]},
  {id: 'birthday', name: 'Happy Birthday to You', by: 'Mildred and Patty Hill', level: 'Medium', bpm: 96, bar: 3, parts: [
    ['G3*.75 G3*.25 A3 G3 C4 B3*2', 'r*1 C*3 G*2', 'Hap py birth day to you'],
    ['G3*.75 G3*.25 A3 G3 D4 C4*2', 'r*1 G*3 C*2', 'Hap py birth day to you'],
    ['G3*.75 G3*.25 G4 E4 C4 B3 A3', 'r*1 C*3 F*2', 'Hap py birth day dear some one'],
    ['F4*.75 F4*.25 E4 C4 D4 C4*2', 'r*1 C*2 G*1 C*2', 'Hap py birth day to you']]},
  {id: 'auld', name: 'Auld Lang Syne', by: 'Words by Robert Burns, 1788', level: 'Medium', bpm: 92, bar: 4, parts: [
    ['C4 F4*1.5 F4*.5 F4 A4 G4*1.5 F4*.5 G4 A4 F4*1.5 F4*.5 A4 C5 D5*3', 'r*1 F*4 C*4 F*4 Bb*3', 'Should auld ac quaint ance be for got and nev er brought to mind'],
    ['D5 C5*1.5 A4*.5 A4 F4 G4*1.5 F4*.5 G4 A4 F4*1.5 D4*.5 D4 C4 F4*3', 'r*1 F*4 C*4 Bb*2 C*2 F*3', 'Should auld ac quaint ance be for got and days of auld lang syne'],
    ['D5 C5*1.5 A4*.5 A4 F4 G4*1.5 F4*.5 G4 D5 C5*1.5 A4*.5 A4 C5 D5*3', 'r*1 F*4 C*4 F*4 Bb*3', 'For auld – lang – syne my dear for auld – lang – syne'],
    ['D5 C5*1.5 A4*.5 A4 F4 G4*1.5 F4*.5 G4 A4 F4*1.5 D4*.5 D4 C4 F4*3', 'r*1 F*4 C*4 Bb*2 C*2 F*3', 'We’ll take a cup of kind ness yet for days of auld lang syne']]},
  {id: 'green', name: 'Greensleeves', by: 'Traditional English, 1500s', level: 'Hard', bpm: 104, bar: 3, parts: [
    ['A4 C5*2 D5 E5*1.5 F#5*.5 E5 D5*2 B4', 'r*1 Am*3 C*3 G*3', 'A las my love you do me wrong'],
    ['G4*1.5 A4*.5 B4 C5*2 A4 A4*1.5 G#4*.5 A4 B4*2 G#4 E4*2', 'Em*3 Am*3 F*3 E*3 E*2', 'To cast me off dis cour – – te ous ly'],
    ['A4 C5*2 D5 E5*1.5 F#5*.5 E5 D5*2 B4', 'r*1 Am*3 C*3 G*3', 'When I have loved you oh so long'],
    ['G4*1.5 A4*.5 B4 C5*1.5 B4*.5 A4 G#4*1.5 F#4*.5 G#4 A4*3', 'Em*3 Am*3 E*3 Am*3', 'De light ing in your com – pa – ny']]},
  {id: 'elise', name: 'Für Elise', by: 'Ludwig van Beethoven', level: 'Hard', bpm: 84, bar: 3, parts: [
    ['E5*.5 D#5*.5 E5*.5 D#5*.5 E5*.5 B4*.5 D5*.5 C5*.5 A4', 'r*4 Am*1'],
    ['r*.5 C4*.5 E4*.5 A4*.5 B4 r*.5 E4*.5 G#4*.5 B4*.5 C5', 'Am*2 E*3 Am*1'],
    ['r*.5 E4*.5 E5*.5 D#5*.5 E5*.5 D#5*.5 E5*.5 B4*.5 D5*.5 C5*.5 A4', 'Am*2 r*3 Am*1'],
    ['r*.5 C4*.5 E4*.5 A4*.5 B4 r*.5 E4*.5 C5*.5 B4*.5 A4*2', 'Am*2 E*3 Am*2']]},
  {id: 'king', name: 'In the Hall of the Mountain King', by: 'Edvard Grieg', level: 'Hard', bpm: 88, bar: 4, parts: [
    ['A3*.5 B3*.5 C4*.5 D4*.5 E4*.5 C4*.5 E4', 'Am*4'],
    ['D#4*.5 B3*.5 D#4 D4*.5 A#3*.5 D4', 'B*2 A#*2'],
    ['A3*.5 B3*.5 C4*.5 D4*.5 E4*.5 C4*.5 E4*.5 A4*.5', 'Am*4'],
    ['G4*.5 E4*.5 C4*.5 E4*.5 G4*2', 'C*4']]}
];
if (typeof module !== 'undefined') module.exports = SONGS;
