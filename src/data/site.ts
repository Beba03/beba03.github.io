import type { ImageMetadata } from 'astro';
import carePatient from '../assets/projects/careconnect-patient.png';
import careRecord from '../assets/projects/careconnect-record.png';
import careAdmin from '../assets/projects/careconnect-admin.png';
import tradeHome from '../assets/projects/tradesim-home.png';
import tradeStock from '../assets/projects/tradesim-stock.png';
import tradeBuy from '../assets/projects/tradesim-buy.png';
import csharp from '../assets/icons/csharp.webp';
import dotnet from '../assets/icons/dotnet.webp';
import react from '../assets/icons/react.webp';
import javascript from '../assets/icons/javascript.webp';
import azure from '../assets/icons/azure.webp';
import java from '../assets/icons/java.webp';
import mysql from '../assets/icons/mysql.webp';
import python from '../assets/icons/python.webp';
import postgresql from '../assets/icons/postgresql.webp';
import tailwind from '../assets/icons/tailwind.webp';
import php from '../assets/icons/php.webp';
import c from '../assets/icons/c.webp';

export const person = {
  name: 'Mohamed ElFeky',
  role: 'Software Engineer',
  location: 'United Kingdom',
  email: 'MohamedElFeky03@outlook.com',
  github: 'https://github.com/Beba03',
  linkedin: 'https://www.linkedin.com/in/mohamedelfeky-',
  intro:
    'I build full-stack applications with C#, .NET and React, and run them on Azure. First Class Software Engineering graduate, looking for a graduate or junior role.',
};

interface Shot {
  image: ImageMetadata;
  alt: string;
  /** Centres a small capture. The others fill the window's width and pan down if they are taller. */
  fit?: 'contain';
}

export interface Step {
  title: string;
  note: string;
}

interface Tech {
  name: string;
  icon?: ImageMetadata;
}

export interface Project {
  slug: string;
  name: string;
  summary: string;
  tech: Tech[];
  /** Where clicking the visual goes. */
  link: string;
  linkLabel: string;
  repo?: string;
  background: string;
  shots: Shot[];
  /** Show the animated chess board instead of screenshots. */
  chess?: boolean;
  caption: string;
  detail: { heading: string; body: string }[];
  flows: { name: string; steps: Step[] }[];
}

export const projects: Project[] = [
  {
    slug: 'careconnect',
    name: 'CareConnect',
    summary:
      'Appointments, records and prescriptions for patients, doctors and admins, in one place',
    tech: [{ name: 'ASP.NET Core', icon: dotnet }, { name: 'React', icon: react }, { name: 'Azure', icon: azure }],
    link: 'https://github.com/Beba03/CareConnect',
    linkLabel: 'View CareConnect on GitHub',
    repo: 'https://github.com/Beba03/CareConnect',
    background: '#f8fafc',
    shots: [
      { image: carePatient, alt: 'CareConnect patient dashboard with appointment counts, quick actions and recent records' },
      { image: careRecord, alt: 'CareConnect medical record as a doctor sees it, with a prescription and edit controls' },
      { image: careAdmin, alt: 'CareConnect admin dashboard with totals for doctors, patients, appointments and records' },
    ],
    caption: 'All patient data shown is fictional',
    detail: [
      {
        heading: 'The problem',
        body: 'Patient records in UK primary care are often split across separate systems. CareConnect explores what a single cloud platform for records, appointments and clinical notes could look like.',
      },
      {
        heading: 'Three roles, strict boundaries',
        body: 'Patients, doctors and administrators sign in with a password or Microsoft account. The API checks their role on each protected route, and only shows an appointment to the people it belongs to.',
      },
      {
        heading: 'Booking that finds the doctor',
        body: 'A patient picks a specialism and a time. The API accepts half-hour slots between 9am and 5pm, then assigns the first doctor in that specialism who is free.',
      },
      {
        heading: '30 test cases, no real patient data',
        body: 'The deployed system passed 30 functional and security test cases. Development used only fictional data and followed UK GDPR principles.',
      },
    ],
    flows: [
      {
        name: 'When someone uses the app',
        steps: [
          { title: 'React client', note: 'Azure Static Web Apps' },
          { title: 'ASP.NET Core API', note: 'Checks token and role' },
          { title: 'Services and repositories', note: 'Entity Framework Core' },
          { title: 'Azure SQL', note: 'Records and appointments' },
        ],
      },
      {
        name: 'Every morning',
        steps: [
          { title: 'Azure Function', note: 'Runs at 8am UTC' },
          { title: 'Azure SQL', note: 'Finds tomorrow’s appointments' },
          { title: 'SendGrid', note: 'Emails each patient' },
        ],
      },
      {
        name: 'When an admin adds a doctor',
        steps: [
          { title: 'ASP.NET Core API', note: 'Creates the account' },
          { title: 'Azure Function', note: 'Called over HTTP' },
          { title: 'SendGrid', note: 'Sends the welcome email' },
        ],
      },
    ],
  },
  {
    slug: 'tradesim',
    name: 'TradeSim',
    summary: 'Practise trading real stocks with $50,000 of virtual cash',
    tech: [{ name: 'ASP.NET Core', icon: dotnet }, { name: 'React', icon: react }, { name: 'MySQL', icon: mysql }],
    link: 'https://github.com/Beba03/Tradesim',
    linkLabel: 'View TradeSim on GitHub',
    repo: 'https://github.com/Beba03/Tradesim',
    background: '#000000',
    shots: [
      { image: tradeHome, alt: 'TradeSim home page with a grid of stocks, prices, daily changes and trade buttons' },
      { image: tradeStock, alt: 'TradeSim page for Apple stock with its price, market details and buy and sell buttons', fit: 'contain' },
      { image: tradeBuy, alt: 'TradeSim order window buying two Apple shares', fit: 'contain' },
    ],
    caption: 'Prices are from when the screens were captured',
    detail: [
      {
        heading: 'The problem',
        body: 'Learning to invest usually means risking money. TradeSim gives new investors real companies and market prices with a virtual balance, so mistakes cost nothing.',
      },
      {
        heading: 'Live prices on a small budget',
        body: 'The free market data plan allowed 250 requests a day. The API saves each price in the database and only asks the provider again when that price is out of date.',
      },
      {
        heading: 'Orders that add up',
        body: 'The server sets the price for every order. A purchase needs enough cash and a sale needs enough shares, then the balance, order history and portfolio are updated.',
      },
      {
        heading: 'Watchlists, returns and comments',
        body: 'Users can sign in with Google, search for stocks, save favourites to a watchlist, follow their returns and comment on each stock.',
      },
    ],
    flows: [
      {
        name: 'When someone places an order',
        steps: [
          { title: 'React client', note: 'Sends ticker and quantity' },
          { title: 'Orders controller', note: 'Reads the user from the token' },
          { title: 'Order service', note: 'Checks cash or shares' },
          { title: 'MySQL', note: 'Saves order and portfolio' },
        ],
      },
      {
        name: 'When a price is out of date',
        steps: [
          { title: 'Stock service', note: 'Checks the saved price' },
          { title: 'Financial Modeling Prep', note: 'Returns the market price' },
          { title: 'MySQL', note: 'Keeps it for the next request' },
        ],
      },
    ],
  },
  {
    slug: 'chess',
    name: 'Chess',
    summary: 'A complete two-player chess game, built from scratch in Java',
    tech: [{ name: 'Java', icon: java }, { name: 'Swing' }],
    link: 'https://github.com/Beba03/chess-game',
    linkLabel: 'View Chess on GitHub',
    repo: 'https://github.com/Beba03/chess-game',
    background: '#2b2925',
    shots: [],
    chess: true,
    caption: 'The 1858 Opera Game, replayed with the app’s own pieces and colours',
    detail: [
      {
        heading: 'The challenge',
        body: 'Chess looks simple until you write the rules. A move can be legal for the piece and still be illegal because it leaves the king in check. Castling, en passant, promotion and undo all had to work too.',
      },
      {
        heading: 'Pieces that know how to move',
        body: 'Every piece builds on a shared Piece class and adds its own movement. White and black sets are created by separate factories that follow the same interface.',
      },
      {
        heading: 'Rules kept apart from the screen',
        body: 'The code is split into game rules, pieces and interface, so the Swing window displays the game without deciding what is legal.',
      },
      {
        heading: 'Knowing when it ends',
        body: 'The game tracks check, wins, stalemate and draws where neither side has enough pieces left to win.',
      },
    ],
    flows: [
      {
        name: 'When a player moves',
        steps: [
          { title: 'Swing window', note: 'Reads the chosen squares' },
          { title: 'Chess rules', note: 'Checks the move is legal' },
          { title: 'Game board', note: 'Updates the pieces' },
          { title: 'Game status', note: 'Looks for check or an ending' },
        ],
      },
    ],
  },
];

/** One felucca each. */
export const stack: { name: string; icon: ImageMetadata; note?: string }[] = [
  { name: 'C#', icon: csharp, note: 'CareConnect, TradeSim' },
  { name: 'React', icon: react, note: 'CareConnect, TradeSim' },
  { name: 'Microsoft Azure', icon: azure, note: 'CareConnect, certified' },
  { name: 'Java', icon: java, note: 'Chess' },
  { name: 'JavaScript', icon: javascript, note: 'CareConnect, TradeSim' },
  { name: 'ASP.NET Core', icon: dotnet, note: 'CareConnect, TradeSim' },
  { name: 'Python', icon: python, note: 'Certified' },
  { name: 'MySQL', icon: mysql, note: 'TradeSim' },
  { name: 'C', icon: c },
  { name: 'Tailwind CSS', icon: tailwind, note: 'CareConnect, TradeSim' },
  { name: 'PostgreSQL', icon: postgresql },
  { name: 'PHP', icon: php },
];

export const certifications = [
  {
    name: 'Azure Fundamentals',
    detail: 'Microsoft Certified, AZ-900',
    date: 'Apr 2026',
    icon: azure,
    link: 'https://learn.microsoft.com/api/credentials/share/en-gb/MohamedElFeky-5675/863BD176FCFC74AF?sharingId=8AF253C092EE70AC',
  },
  {
    name: 'C# for .NET Developers',
    detail: 'Coursera',
    date: 'Aug 2023',
    icon: csharp,
    link: 'https://coursera.org/share/063931ffc72e7fdda3f55ba7b34548a0',
  },
  {
    name: 'Python for Data Science, AI & Development',
    detail: 'Coursera',
    date: 'Aug 2023',
    icon: python,
    link: 'https://coursera.org/share/6102c82c79daad905011481bafdf33db',
  },
];
