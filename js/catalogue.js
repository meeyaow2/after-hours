/* The collection. One entry per record; nothing else in the code repeats it.
   audio     file in this repository. Remove the line and the record falls back
             to Spotify, with the page saying so.
   spotify   track (or album) path on open.spotify.com
   cover     album artwork on Apple's image server, each one checked by eye.
             If one ever fails to load, a search finds a replacement */
export const RECORDS = [
  {
    song: "When I Was Your Man", artist: "Bruno Mars", album: "Unorthodox Jukebox",
    color: "#694535", ink: "#e7c8a3",
    audio: "assets/audio/bruno-mars-when-i-was-your-man.mp3",
    spotify: "track/0nJW01T7XtvILxQgC5J7Wh",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e0/a4/7c/e0a47c6f-005a-9f9f-ce29-8e858e2bcfcb/075679957283.jpg/600x600bb.jpg",
  },
  {
    song: "LIMBO", artist: "keshi", album: "GABRIEL",
    color: "#303d49", ink: "#c9d7d4",
    audio: "assets/audio/keshi-limbo.mp3",
    spotify: "track/2bdVgAQgosGUJoViVDNeOV",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/e2/de/98/e2de9860-b40b-e33f-f68e-ab8e0956a538/22UMGIM07345.rgb.jpg/600x600bb.jpg",
  },
  {
    song: "BIRDS OF A FEATHER", artist: "Billie Eilish", album: "HIT ME HARD AND SOFT",
    color: "#3c4561", ink: "#e4d3bd",
    audio: "assets/audio/Billie-Eilish-birds-of-a-feather.mp3",
    spotify: "track/6dOtVTDdiauQNBQEDOtlAB",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/600x600bb.jpg",
  },
  {
    song: "Easy On Me", artist: "Adele", album: "30",
    color: "#705047", ink: "#e8cdbb",
    audio: "assets/audio/Adele-Easy-On-Me.mp3",
    spotify: "track/0gplL1WMoJ6iYaPgMCL0gX",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/73/6d/7c/736d7cfb-c79d-c9a9-4170-5e71d008dea1/886449666430.jpg/600x600bb.jpg",
  },
  {
    song: "Die With A Smile", artist: "Lady Gaga and Bruno Mars", album: "Die With A Smile",
    color: "#644b3e", ink: "#eadabf",
    audio: "assets/audio/bruno-mars-lady-gaga-Die-With-A-Smile.mp3",
    spotify: "track/2plbrEY59IikOBgBGLjaoe",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/11/ae/f2/11aef294-f57c-bab9-c9fc-529162984e62/24UMGIM85348.rgb.jpg/600x600bb.jpg",
  },
  {
    song: "Soft Spot", artist: "keshi", album: "Requiem",
    color: "#5e534b", ink: "#efdfd3",
    audio: "assets/audio/keshi-Soft-Spot.mp3",
    spotify: "track/2aL4lMGhWdPpyPL6COPou7",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a6/a3/20/a6a32054-f43f-12b3-4019-1f201b6c56b2/24UMGIM70300.rgb.jpg/600x600bb.jpg",
  },
  {
    song: "ocean eyes", artist: "Billie Eilish", album: "dont smile at me",
    color: "#49544c", ink: "#dcd9bb",
    audio: "assets/audio/ocean-eyes.mp3",
    spotify: "track/2uIX8YMNjGMD7441kqyyNU",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/02/1d/30/021d3036-5503-3ed3-df00-882f2833a6ae/17UM1IM17026.rgb.jpg/600x600bb.jpg",
  },
  {
    song: "Someone Like You", artist: "Adele", album: "21",
    color: "#574d45", ink: "#e9d6c2",
    audio: "assets/audio/adele-someone-like-you.mp3",
    spotify: "track/3bNv3VuUOKgrf5hu3YcuRo",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/eb/ca/25/ebca2596-cd1e-b295-91a3-771c868d0a79/191404113868.png/600x600bb.jpg",
  },
  {
    song: "Is It A Crime?", artist: "No Guidnce", album: "Is It A Crime?",
    color: "#593a31", ink: "#f3dec4",
    audio: "assets/audio/no-guidance-is-it-a-crime.mp3",
    spotify: "track/1qMGKezowkSv2yAft4K74l",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/8b/fc/a9/8bfca973-2a9a-c650-e790-707d7d2e56be/00842812193316_Cover.jpg/600x600bb.jpg",
  },
  {
    song: "Test Of Time", artist: "OSA", album: "Quarter Life Crisis",
    color: "#4f584e", ink: "#f3ddbd",
    audio: "assets/audio/Test%20Of%20Time.mp3",
    spotify: "album/2xARgsu8biG9O45h0twQPP",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/75/ef/35/75ef350a-bca7-c75f-a9b4-09ca72c54cd3/artwork.jpg/600x600bb.jpg",
  },
  {
    song: "Heartbreak Anniversary", artist: "GIVĒON", album: "Heartbreak Anniversary",
    color: "#555049", ink: "#efe0c7",
    audio: "assets/audio/GIV%C4%92ON-%20Heartbreak-Anniversary.mp3",
    spotify: "track/2QfznFotJNZmnIEYFdzE5T",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/51/89/1b/51891b63-e1cd-bda7-9473-31fb6b473040/886448298816.jpg/600x600bb.jpg",
  },
  {
    song: "SLOW DANCING IN THE DARK", artist: "Joji", album: "SLOW DANCING IN THE DARK",
    color: "#493a38", ink: "#f1e2d5",
    audio: "assets/audio/Joji%20-%20SLOW%20DANCING%20IN%20THE%20DARK.mp3",
    spotify: "track/0rKtyWc8bvkriBthvHKY8d",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/10/94/bc/1094bcd8-7c1d-e9ba-567e-35040bb01f6f/190296925382_Cover.jpg/600x600bb.jpg",
  },
];

/* Kevin MacLeod (incompetech.com), licensed under CC BY 4.0. The credit in the
   Sound panel is a condition of that licence. */
const incompetech = file => `https://incompetech.com/music/royalty-free/mp3-royaltyfree/${encodeURIComponent(file)}.mp3`;
export const JAZZ = [
  { name: 'Long Stroll', note: 'brushed drums and trumpet', url: incompetech('Long Stroll') },
  { name: 'Night on the Docks', note: 'trumpet', url: incompetech('Night on the Docks - Trumpet') },
  { name: 'On the Cool Side', note: 'sax and trumpet', url: incompetech('On the Cool Side') },
  { name: 'Spy Glass', note: 'jazz ensemble', url: incompetech('Spy Glass') },
];

/* ?source=spotify ignores the files above, to try the licensed way of playing. */
if (new URLSearchParams(location.search).get('source') === 'spotify') for (const record of RECORDS) delete record.audio;
