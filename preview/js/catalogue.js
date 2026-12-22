/* The collection. This public preview holds no songs and no album covers. */
export const RECORDS = [
  {
    song: "When I Was Your Man", artist: "Bruno Mars", album: "Unorthodox Jukebox",
    color: "#694535", ink: "#e7c8a3",
    file: "bruno-mars-when-i-was-your-man.mp3",
  },
  {
    song: "LIMBO", artist: "keshi", album: "GABRIEL",
    color: "#303d49", ink: "#c9d7d4",
    file: "keshi-limbo.mp3",
  },
  {
    song: "BIRDS OF A FEATHER", artist: "Billie Eilish", album: "HIT ME HARD AND SOFT",
    color: "#3c4561", ink: "#e4d3bd",
    file: "Billie-Eilish-birds-of-a-feather.mp3",
  },
  {
    song: "Easy On Me", artist: "Adele", album: "30",
    color: "#705047", ink: "#e8cdbb",
    file: "Adele-Easy-On-Me.mp3",
  },
  {
    song: "Die With A Smile", artist: "Lady Gaga and Bruno Mars", album: "Die With A Smile",
    color: "#644b3e", ink: "#eadabf",
    file: "bruno-mars-lady-gaga-Die-With-A-Smile.mp3",
  },
  {
    song: "Soft Spot", artist: "keshi", album: "Requiem",
    color: "#5e534b", ink: "#efdfd3",
    file: "keshi-Soft-Spot.mp3",
  },
  {
    song: "ocean eyes", artist: "Billie Eilish", album: "dont smile at me",
    color: "#49544c", ink: "#dcd9bb",
    file: "ocean-eyes.mp3",
  },
  {
    song: "Someone Like You", artist: "Adele", album: "21",
    color: "#574d45", ink: "#e9d6c2",
    file: "adele-someone-like-you.mp3",
  },
  {
    song: "Is It A Crime?", artist: "No Guidnce", album: "Is It A Crime?",
    color: "#593a31", ink: "#f3dec4",
    file: "no-guidance-is-it-a-crime.mp3",
  },
  {
    song: "Test Of Time", artist: "OSA", album: "Quarter Life Crisis",
    color: "#4f584e", ink: "#f3ddbd",
    file: "Test Of Time.mp3",
  },
  {
    song: "Heartbreak Anniversary", artist: "GIVĒON", album: "Heartbreak Anniversary",
    color: "#555049", ink: "#efe0c7",
    file: "GIVĒON- Heartbreak-Anniversary.mp3",
  },
  {
    song: "SLOW DANCING IN THE DARK", artist: "Joji", album: "SLOW DANCING IN THE DARK",
    color: "#493a38", ink: "#f1e2d5",
    file: "Joji - SLOW DANCING IN THE DARK.mp3",
  },
];

/* Background jazz, separate from the records and hosted in assets/music: live jazz
   orchestras of the United States Army and Air Force, playing pieces written by
   their own members. Public domain. Evidence for each file: docs/CREDITS.md */
const PUBLIC_DOMAIN = 'Public domain, work of the United States government';
const blues = (name, composer, file, page) => ({
  name, artist: 'U.S. Army Blues', composer, url: `assets/music/${file}.mp3`, licence: PUBLIC_DOMAIN,
  source: `https://freemusicarchive.org/music/US_Army_Blues/Live_At_Blues_Alley/0_-_${page}/`,
});
export const MUSIC = [
  blues('Bayou Farewell', 'Graham Breedlove', 'bayou-farewell', '07_-_The_US_Army_Blues_-_Bayou_Farewell'),
  blues("Kelli's Number", 'Regan Brough', 'kellis-number', '08_-_The_US_Army_Blues_-_Kellis_Number'),
  blues('Walk That Dog', 'Regan Brough', 'walk-that-dog', '11_-_The_US_Army_Blues_-_Walk_That_Dog'),
  blues('Not On The Bus', 'Matt Niess', 'not-on-the-bus', '04_-_The_US_Army_Blues_-_Not_On_The_Bus'),
  {
    name: 'Sheridan Square', artist: 'Airmen of Note', composer: 'Kevin Cerovich', url: 'assets/music/sheridan-square.mp3', licence: PUBLIC_DOMAIN,
    source: 'https://commons.wikimedia.org/wiki/File:Sheridan_Square_-_Airmen_of_Note_-_United_States_Air_Force_Band.mp3',
  },
];

/* A name for each record that survives any reordering of the shelves. */
export const recordId = ({ artist, song }) => `${artist} / ${song}`;

/* The record a song title or file name belongs to, or -1. */
const plain = text => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function recordFor(text) {
  const name = plain(text), exact = RECORDS.findIndex(r => plain(r.file) === name);
  if (exact >= 0) return exact;
  const found = RECORDS.map((r, i) => [plain(r.song), i]).filter(([song]) => ` ${name} `.includes(` ${song} `));
  return found.sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? -1;
}
