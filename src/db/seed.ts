import { inArray } from 'drizzle-orm';
import { db } from './index.ts';
import { adminSettings, ambulanceCategories } from './schema.ts';

let seeded = false;

export async function ensureSeedData() {
  if (seeded) return;

  const defaultSettings: Array<{ key: string; value: string }> = [
    { key: 'brandName', value: 'JEEVAN24' },
    { key: 'tagline', value: 'Emergency Road Ambulance Service, Just One Click Away.' },
    { key: 'founderName', value: 'Amit Kumar' },
    { key: 'primaryPhone', value: '9350883147' },
    { key: 'whatsappPhone', value: '7056837513' },
    { key: 'contactEmail', value: 'amittechapp@gmail.com' },
    { key: 'serviceArea', value: 'All 22 Districts of Haryana, India' },
    {
      key: 'announcement',
      value: 'JEEVAN24 · 24/7 Road Ambulance Dispatch Across All 22 Districts of Haryana',
    },
    { key: 'heroTitle', value: 'YOUR ROAD AMBULANCE, JUST ONE CLICK AWAY.' },
    {
      key: 'heroSubtitle',
      value: 'Fast, reliable and convenient road ambulance booking across Haryana with JEEVAN24.',
    },
    { key: 'aboutHeading', value: 'Emergency Road Care for Everyone Who Needs It' },
    {
      key: 'aboutBody',
      value:
        'JEEVAN24 connects patients and families with verified nearby road ambulance drivers across Haryana. Built to eliminate delayed phone chains during critical minutes, the platform coordinates Basic Life Support, Advanced Life Support, ICU, Oxygen, and scheduled patient transfer road ambulances in one clear workflow.',
    },
    { key: 'driverRegistrationFee', value: '499' },
    { key: 'logoUrl', value: '' },
  ];

  for (const item of defaultSettings) {
    await db
      .insert(adminSettings)
      .values(item)
      .onConflictDoNothing({ target: adminSettings.key });
  }

  // Ensure only Road Ambulance categories are active/present
  await db
    .delete(ambulanceCategories)
    .where(inArray(ambulanceCategories.slug, ['air', 'train']));

  const roadCategories = [
    {
      slug: 'road',
      name: 'Road Ambulance (Rapid Response)',
      shortCode: 'ROAD',
      description:
        'Rapid-response ground road ambulances stationed across Haryana districts for emergency accident, trauma, and urgent hospital transport.',
      equipmentSummary: 'GPS dispatch, medical stretcher, first-aid & trauma kit',
      baseFareLabel: 'District & Km Based',
      isBookable: false,
      isActive: true,
      sortOrder: 1,
    },
    {
      slug: 'bls',
      name: 'Basic Life Support (BLS) Road Ambulance',
      shortCode: 'BLS',
      description:
        'Equipped road ambulance for non-critical emergencies, patient stabilization, fracture immobilization, and supervised hospital transport.',
      equipmentSummary: 'Patient stretcher, first-aid trauma pack, suction & vitals kit',
      baseFareLabel: 'Standard District Rate',
      isBookable: true,
      isActive: true,
      sortOrder: 2,
    },
    {
      slug: 'als',
      name: 'Advanced Life Support (ALS) Road Ambulance',
      shortCode: 'ALS',
      description:
        'High-acuity emergency road ambulance fitted with cardiac monitoring, airway management, and paramedic-ready emergency support.',
      equipmentSummary: 'Multipara monitor, defibrillator support, IV & airway gear',
      baseFareLabel: 'ALS Dispatch Rate',
      isBookable: true,
      isActive: true,
      sortOrder: 3,
    },
    {
      slug: 'icu',
      name: 'ICU Road Ambulance',
      shortCode: 'ICU',
      description:
        'Mobile critical-care road unit designed for ventilator-dependent and cardiac patients requiring continuous intensive monitoring.',
      equipmentSummary: 'Transport ventilator, cardiac monitor, infusion pumps, O2 bank',
      baseFareLabel: 'Critical Care Rate',
      isBookable: true,
      isActive: true,
      sortOrder: 4,
    },
    {
      slug: 'oxygen',
      name: 'Oxygen Road Ambulance',
      shortCode: 'O2',
      description:
        'Dedicated respiratory support road ambulance carrying high-capacity medical oxygen cylinders, flowmeters, and pulse oximetry.',
      equipmentSummary: 'Dual jumbo O2 cylinders, flowmeter manifold, SpO2 monitor',
      baseFareLabel: 'Oxygen Support Rate',
      isBookable: true,
      isActive: true,
      sortOrder: 5,
    },
    {
      slug: 'transfer',
      name: 'Patient Transfer Road Ambulance',
      shortCode: 'XFER',
      description:
        'Comfortable scheduled inter-hospital, discharge-to-home, and diagnostic visit road transport across Haryana and NCR hospitals.',
      equipmentSummary: 'Cushioned stretcher, attendant seating, climate-controlled cabin',
      baseFareLabel: 'Scheduled Transfer Rate',
      isBookable: true,
      isActive: true,
      sortOrder: 6,
    },
  ];

  for (const cat of roadCategories) {
    await db
      .insert(ambulanceCategories)
      .values(cat)
      .onConflictDoUpdate({
        target: ambulanceCategories.slug,
        set: {
          name: cat.name,
          description: cat.description,
          isBookable: cat.isBookable,
          sortOrder: cat.sortOrder,
          updatedAt: new Date(),
        },
      });
  }

  seeded = true;
}
