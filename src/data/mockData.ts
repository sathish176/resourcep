import type {
  DepartmentInfo,
  ResourceItem,
  ResourceRequest,
  StarterPack,
  SeniorMentor,
  CommunityPost,
} from '../types';

export const COLLEGE_INFO = {
  name: 'PSG Institute of Technology and Applied Research',
  shortName: 'PSG iTech',
  allowedEmailDomain: '@psgitech.ac.in',
};

export interface CreatorInfo {
  name: string;
  email: string;
  role: 'Main Creator' | 'Co-Creator';
}

export const MAIN_CREATOR: CreatorInfo = {
  name: 'SATHISHWARAN N',
  email: '26c142@psgitech.ac.in',
  role: 'Main Creator',
};

export const MAIN_CREATOR_EMAILS: string[] = [
  '26c142@psgitech.ac.in',
  '24c142@psgitech.ac.in',
];

export const CO_CREATORS: CreatorInfo[] = [
  { name: 'YOGITA A', email: '26c157@psgitech.ac.in', role: 'Co-Creator' },
  { name: 'TEJ S J', email: '26c154@psgitech.ac.in', role: 'Co-Creator' },
  { name: 'DIVYA T', email: '26c115@psgitech.ac.in', role: 'Co-Creator' },
  { name: 'DIKSHIYAA K', email: '26c114@psgitech.ac.in', role: 'Co-Creator' },
];

export const ALL_CREATORS: CreatorInfo[] = [MAIN_CREATOR, ...CO_CREATORS];

export function isMainCreatorEmail(email?: string | null): boolean {
  if (!email) return false;
  const cleaned = email.trim().toLowerCase();
  return MAIN_CREATOR_EMAILS.some((e) => e.toLowerCase() === cleaned);
}

export function isCreatorEmail(email?: string | null): boolean {
  if (!email) return false;
  if (isMainCreatorEmail(email)) return true;
  const cleaned = email.trim().toLowerCase();
  return ALL_CREATORS.some((c) => c.email.toLowerCase() === cleaned);
}

export function getCreatorByEmail(email?: string | null): CreatorInfo | undefined {
  if (!email) return undefined;
  const cleaned = email.trim().toLowerCase();
  if (isMainCreatorEmail(cleaned)) {
    return {
      name: MAIN_CREATOR.name,
      email: cleaned,
      role: 'Main Creator',
    };
  }
  return ALL_CREATORS.find((c) => c.email.toLowerCase() === cleaned);
}

export function formatWhatsAppLink(phoneOrWa?: string, prefillText?: string): string {
  const digits = (phoneOrWa || '').replace(/\D/g, '');
  if (!digits) return '#';
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const msg = prefillText ? `?text=${encodeURIComponent(prefillText)}` : '';
  return `https://wa.me/${normalized}${msg}`;
}

export function isPsgCollegeEmail(email: string): boolean {
  const cleaned = email.trim().toLowerCase();
  return cleaned.endsWith(COLLEGE_INFO.allowedEmailDomain) && cleaned.length > COLLEGE_INFO.allowedEmailDomain.length;
}

export const PRICE_RULES = {
  RECOMMENDED_AFFORDABLE_PERCENT: 0.6, // Optional guide only; sellers set any valid price >= ₹1
};

export function calculateRecommendedPrice(originalPrice: number): number {
  if (!originalPrice || Number(originalPrice) <= 0) return 500;
  return Math.max(1, Math.floor(Number(originalPrice) * PRICE_RULES.RECOMMENDED_AFFORDABLE_PERCENT));
}

export const ASSETS = {
  calculator: '/src/assets/images/calc_instrument_1795877073209.jpg',
  arduino: '/src/assets/images/arduino_sensors_1795877073224.jpg',
  drafting: '/src/assets/images/drafting_kit_1795877074028.jpg',
  caliper: '/src/assets/images/vernier_caliper_1795877074253.jpg',
  design: '/src/assets/images/design_markers_1795877074905.jpg',
  fpga: '/src/assets/images/fpga_lab_board_1795877074197.jpg',
  books: '/src/assets/images/cat_books_reference_1795878231809.jpg',
  lab: '/src/assets/images/cat_lab_equipment_1795878232556.jpg',
  civil: '/src/assets/images/cat_civil_materials_1795878231953.jpg',
  notes: '/src/assets/images/cat_academic_notes_1795878232769.jpg',
  sports: '/src/assets/images/cat_sports_equipment_1795878233049.jpg',
};

export const DEPARTMENTS: DepartmentInfo[] = [
  {
    code: 'CE',
    name: 'Civil Engineering',
    shortDesc: 'Surveying instruments, drawing kits, geological samples & structural models.',
    accent: 'from-violet-500 to-indigo-500',
    suggestions: [
      'Surveying instruments',
      'Drawing kits',
      'Geological samples',
      'Measuring tools',
      'Building material samples',
      'Structural model materials',
      'Textbooks',
    ],
    announcement: 'PSG iTech Civil Hub: Sem 1–2 sheet tubes & mini drafters available free in Pass It On.',
  },
  {
    code: 'ME',
    name: 'Mechanical Engineering',
    shortDesc: 'Vernier calipers, micrometers, workshop tools & CAD learning kits.',
    accent: 'from-purple-500 to-pink-500',
    suggestions: [
      'Vernier calipers',
      'Micrometers',
      'Mechanical tools',
      'Workshop materials',
      'CAD learning materials',
      'Model components',
    ],
    announcement: 'Workshop practical exam week: weekly caliper renting & free borrowing open.',
  },
  {
    code: 'CSE',
    name: 'Computer Science Engineering',
    shortDesc: 'Computer accessories, hardware components, programming books & dev boards.',
    accent: 'from-fuchsia-500 to-purple-600',
    suggestions: [
      'Computer accessories',
      'Hardware components',
      'Programming books',
      'Development boards',
      'Networking materials',
      'Project resources',
    ],
    announcement: 'GATE & DSA reference bundles listed at student-friendly negotiable prices by seniors.',
  },
  {
    code: 'ECE',
    name: 'Electronics and Communication Engineering',
    shortDesc: 'Breadboards, electronic components, sensors, circuit kits & microcontrollers.',
    accent: 'from-indigo-500 to-teal-400',
    suggestions: [
      'Breadboards',
      'Electronic components',
      'Sensors',
      'Circuit kits',
      'Microcontrollers',
      'Laboratory materials',
    ],
    announcement: 'Cross-dept alert: RAI & ICE teams are actively requesting Arduino & sensor kits.',
  },
  {
    code: 'EEE',
    name: 'Electrical and Electronics Engineering',
    shortDesc: 'Electrical components, measuring instruments, circuit & laboratory kits.',
    accent: 'from-amber-500 to-pink-500',
    suggestions: [
      'Electrical components',
      'Measuring instruments',
      'Circuit materials',
      'Laboratory kits',
      'Machine models',
    ],
    announcement: 'Multimeters & clamp probes donated free by 8th-semester lab monitors.',
  },
  {
    code: 'AI & DS',
    name: 'Artificial Intelligence and Data Science',
    shortDesc: 'Programming materials, computing accessories, AI & DS books & edge boards.',
    accent: 'from-purple-500 to-emerald-400',
    suggestions: [
      'Programming materials',
      'Computing accessories',
      'AI and data science books',
      'Project components',
      'Educational resources',
    ],
    announcement: 'Sharing Deep Learning texts & edge compute kits across CSE and RAI.',
  },
  {
    code: 'RAI',
    name: 'Robotics and Artificial Intelligence',
    shortDesc: 'Motors, sensors, robotics components, chassis parts & microcontroller kits.',
    accent: 'from-pink-500 to-violet-600',
    suggestions: [
      'Motors',
      'Sensors',
      'Robotics components',
      'Chassis parts',
      'Microcontrollers',
      'Project kits',
    ],
    announcement: 'Robotics project sprint: rent or borrow servo actuators & sensor arrays on campus.',
  },
  {
    code: 'B.Design',
    name: 'B.Design Engineering',
    shortDesc: 'Sketching materials, craft supplies, design tools & prototyping materials.',
    accent: 'from-rose-500 to-purple-500',
    suggestions: [
      'Sketching materials',
      'Craft supplies',
      'Design tools',
      'Model-making materials',
      'Prototyping supplies',
      'Design references',
    ],
    announcement: 'Leftover acrylic sheets & Copic markers ready to swap for hardware kits.',
  },
  {
    code: 'VLSI',
    name: 'Electronics Engineering (VLSI)',
    shortDesc: 'Digital electronics materials, circuit boards, FPGAs & semiconductor texts.',
    accent: 'from-teal-400 to-violet-600',
    suggestions: [
      'Digital electronics materials',
      'Circuit boards',
      'Development boards',
      'Semiconductor textbooks',
      'Electronic components',
    ],
    announcement: 'Basys 3 / Zynq FPGA trainer boards available for flexible weekly rental & borrowing.',
  },
  {
    code: 'ICE',
    name: 'Instrumentation and Control Engineering',
    shortDesc: 'Sensors, transducers, measurement instruments & control-system kits.',
    accent: 'from-emerald-400 to-indigo-500',
    suggestions: [
      'Sensors',
      'Transducers',
      'Measurement instruments',
      'Control-system kits',
      'Instrumentation components',
    ],
    announcement: 'PID controller & thermocouple lab kits listed at affordable negotiable prices.',
  },
];

export const CATEGORIES: string[] = [
  'Books and Reference Materials',
  'Engineering Drawing Kits',
  'Calculators and Instruments',
  'Laboratory Equipment',
  'Electronics and Components',
  'Mechanical Tools',
  'Civil Engineering Materials',
  'Design and Creative Materials',
  'Project Components',
  'Academic Notes and Records',
  'Stationery and Supplies',
  'Sports Equipment',
  'Software and Digital Learning Resources',
  'Other Useful Resources',
];

export const CATEGORY_IMAGES: Record<string, string> = {
  'Books and Reference Materials': ASSETS.books,
  'Engineering Drawing Kits': ASSETS.drafting,
  'Calculators and Instruments': ASSETS.calculator,
  'Laboratory Equipment': ASSETS.lab,
  'Electronics and Components': ASSETS.arduino,
  'Mechanical Tools': ASSETS.caliper,
  'Civil Engineering Materials': ASSETS.civil,
  'Design and Creative Materials': ASSETS.design,
  'Project Components': ASSETS.fpga,
  'Academic Notes and Records': ASSETS.notes,
  'Stationery and Supplies': ASSETS.design,
  'Sports Equipment': ASSETS.sports,
  'Software and Digital Learning Resources': ASSETS.fpga,
};

export const INITIAL_RESOURCES: ResourceItem[] = [];

export const INITIAL_REQUESTS: ResourceRequest[] = [];

export const STARTER_PACKS: StarterPack[] = [
  {
    id: 'pack-1',
    name: 'Civil Engineering Starter Pack',
    department: 'CE',
    semester: 'Sem 1–2',
    items: ['Precision Compass Set', 'Drawing Sheet Tube', 'Surveying Field Book', 'Set Squares & Scale'],
    mrp: 2200,
    price: 750,
    savings: 1450,
  },
  {
    id: 'pack-2',
    name: 'Mechanical Workshop Essentials',
    department: 'ME',
    semester: 'Sem 3–4',
    items: ['Vernier Caliper', 'Micrometer Gauge', 'Safety Goggles', 'Engineering Graphics Kit'],
    mrp: 2900,
    price: 980,
    savings: 1920,
  },
  {
    id: 'pack-3',
    name: 'Electronics Project Kit',
    department: 'ECE',
    semester: 'Sem 3–6',
    items: ['Arduino Microcontroller', '830-Pin Breadboard', 'Ultrasonic Sensor Pack', 'Digital Multimeter'],
    mrp: 3400,
    price: 1150,
    savings: 2250,
  },
  {
    id: 'pack-4',
    name: 'First-Year Academic Essentials',
    department: 'CSE',
    semester: 'Sem 1',
    items: ['Scientific Calculator', 'Lab Coat', 'Solved PYQ Compendium', 'Drafting Supplies'],
    mrp: 2400,
    price: 790,
    savings: 1610,
  },
  {
    id: 'pack-5',
    name: 'Robotics Components Bundle',
    department: 'RAI',
    semester: 'Sem 4–6',
    items: ['4WD Chassis', '4x Gear Motors', 'L298N Driver', 'Ultrasonic Array'],
    mrp: 2100,
    price: 690,
    savings: 1410,
  },
  {
    id: 'pack-6',
    name: 'Design Materials Bundle',
    department: 'B.Design',
    semester: 'Sem 2–4',
    items: ['Sketching Markers', 'A3 Sketchpad', 'Steel Ruler', 'Prototyping Craft Knife'],
    mrp: 3100,
    price: 990,
    savings: 2110,
  },
];

export const SENIOR_MENTORS: SeniorMentor[] = [];

export const INITIAL_POSTS: CommunityPost[] = [];

export const DEMO_IMPACT_MONTHLY = [
  { month: 'Jun', reused: 180, donated: 64, savedK: 42 },
  { month: 'Jul', reused: 260, donated: 95, savedK: 68 },
  { month: 'Aug', reused: 410, donated: 150, savedK: 112 },
  { month: 'Sep', reused: 520, donated: 190, savedK: 145 },
  { month: 'Oct', reused: 610, donated: 230, savedK: 178 },
  { month: 'Nov', reused: 740, donated: 285, savedK: 215 },
];
