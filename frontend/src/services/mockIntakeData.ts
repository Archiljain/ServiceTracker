export interface MockCustomer {
  id: string;
  fullName: string;
  mobileNumber: string;
  email?: string;
  companyName?: string;
  customerType: 'individual' | 'business';
}

export const MOCK_EXISTING_CUSTOMERS: MockCustomer[] = [
  {
    id: 'cust-101',
    fullName: 'Rajesh Verma',
    mobileNumber: '+91 98201 44521',
    email: 'rajesh.verma@apexprecision.in',
    companyName: 'Apex Precision Engineering',
    customerType: 'business',
  },
  {
    id: 'cust-102',
    fullName: 'Anand Kulkarni',
    mobileNumber: '+91 94220 88712',
    email: 'anand.k@kirloskarferrous.com',
    companyName: 'Kirloskar Ferrous Works',
    customerType: 'business',
  },
  {
    id: 'cust-103',
    fullName: 'Sunil Mehta',
    mobileNumber: '+91 98110 33451',
    email: 'sunil@mehtatooling.com',
    companyName: 'Mehta CNC Tooling Ltd',
    customerType: 'business',
  },
  {
    id: 'cust-104',
    fullName: 'Pooja Hegde',
    mobileNumber: '+91 97401 22890',
    email: 'pooja.hegde@southernheavy.com',
    companyName: 'Southern Heavy Fabricators',
    customerType: 'business',
  },
  {
    id: 'cust-105',
    fullName: 'Manoj Pillai',
    mobileNumber: '+91 98470 55192',
    email: 'manoj.pillai@gmail.com',
    companyName: 'Pillai Agro Processing',
    customerType: 'individual',
  },
  {
    id: 'cust-106',
    fullName: 'Harish Nair',
    mobileNumber: '+91 99612 88301',
    email: 'harish@coastalhydraulics.in',
    companyName: 'Coastal Marine Hydraulics',
    customerType: 'business',
  },
  {
    id: 'cust-107',
    fullName: 'Devendra Joshi',
    mobileNumber: '+91 98250 66723',
    email: 'd.joshi@joshifoundry.com',
    companyName: 'Joshi Foundry & Castings',
    customerType: 'business',
  },
];

export const COMMON_MACHINE_CATEGORIES = [
  'Rotary Screw Compressor',
  'Piston Air Compressor',
  'Industrial Chiller',
  'CNC Spindle Unit',
  'Axial Piston Pump',
  'Hydraulic Press Brake',
  'Centrifugal Pump',
  'Generator Set',
  'High Pressure Homogenizer',
  'Industrial Motor / Drive',
  'Heavy Industrial Gearbox',
  'Other Industrial Machinery',
] as const;

export const COMMON_MACHINE_BRANDS = [
  'Atlas Copco',
  'Kirloskar',
  'Ingersoll Rand',
  'Elgi',
  'Makino',
  'Bosch Rexroth',
  'Cummins',
  'Amada',
  'L&T',
  'Kaeser',
  'Voltas',
  'BHEL',
  'Metso',
  'Caterpillar',
  'Other / Custom',
] as const;

export const STANDARD_ACCESSORIES = [
  'Power Cable / Wiring Harness',
  'Foot Pedal Controller',
  'Drive Motor',
  'Mounting Brackets & Hardware',
  'Intake Filter Housing',
  'Operation / Service Manual',
] as const;
