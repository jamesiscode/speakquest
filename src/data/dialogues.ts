import type { Level } from '../types/readAloud';

export type DialogueSpeaker = 'A' | 'B';

export interface DialogueTurn {
  id: string;
  speaker: DialogueSpeaker;
  text: string;
}

export interface PartnerDialogue {
  id: string;
  level: Level;
  number: 1 | 2;
  title: string;
  setting: string;
  focusSkill: string;
  roleA: string;
  roleB: string;
  turns: DialogueTurn[];
}

export const PARTNER_DIALOGUES: PartnerDialogue[] = [
  // Primary 1
  {
    id: 'dlg-p1-1',
    level: 'P1',
    number: 1,
    title: 'At the School Tuck Shop',
    setting: 'Buying a snack at recess',
    focusSkill: 'Polite greetings, clear "please" and "thank you", and rising tone on questions.',
    roleA: 'Shopkeeper',
    roleB: 'Student',
    turns: [
      { id: 'dlg-p1-1-t1', speaker: 'A', text: 'Good morning! What would you like today?' },
      { id: 'dlg-p1-1-t2', speaker: 'B', text: 'Good morning! May I have one cheese bun, please?' },
      { id: 'dlg-p1-1-t3', speaker: 'A', text: 'Sure! Would you like a cold apple juice too?' },
      { id: 'dlg-p1-1-t4', speaker: 'B', text: 'Yes, please! How much is that?' },
      { id: 'dlg-p1-1-t5', speaker: 'A', text: 'That is twelve dollars, please. Here you go!' },
      { id: 'dlg-p1-1-t6', speaker: 'B', text: 'Thank you very much! Have a nice day!' },
    ],
  },
  {
    id: 'dlg-p1-2',
    level: 'P1',
    number: 2,
    title: 'Recess Chat with a New Friend',
    setting: 'School playground at recess',
    focusSkill: 'Friendly introductions, clear short vowels, and cheerful exclamations.',
    roleA: 'Amy',
    roleB: 'Ben',
    turns: [
      { id: 'dlg-p1-2-t1', speaker: 'A', text: 'Hi! My name is Amy. Are you new in Class 1B?' },
      { id: 'dlg-p1-2-t2', speaker: 'B', text: 'Hello, Amy! Yes, I am Ben. Nice to meet you!' },
      { id: 'dlg-p1-2-t3', speaker: 'A', text: 'Nice to meet you too! What snack did you bring today?' },
      { id: 'dlg-p1-2-t4', speaker: 'B', text: 'I brought sweet grapes and two small crackers.' },
      { id: 'dlg-p1-2-t5', speaker: 'A', text: 'Yum! Would you like to play on the slide after eating?' },
      { id: 'dlg-p1-2-t6', speaker: 'B', text: 'Yes, let us go together! That sounds fun!' },
    ],
  },

  // Primary 2
  {
    id: 'dlg-p2-1',
    level: 'P2',
    number: 1,
    title: 'At the Ice Cream Shop',
    setting: 'Ordering a treat after school',
    focusSkill: 'Clear flavour words, polite requests ("Could I have..."), and crisp -s endings.',
    roleA: 'Shop Helper',
    roleB: 'Customer',
    turns: [
      { id: 'dlg-p2-1-t1', speaker: 'A', text: 'Welcome to Sunny Scoops! Which flavour would you like?' },
      { id: 'dlg-p2-1-t2', speaker: 'B', text: 'Hello! Could I have one scoop of mango ice cream, please?' },
      { id: 'dlg-p2-1-t3', speaker: 'A', text: 'Of course! Would you like it in a cup or a waffle cone?' },
      { id: 'dlg-p2-1-t4', speaker: 'B', text: 'In a cup, please. May I add rainbow sprinkles on top?' },
      { id: 'dlg-p2-1-t5', speaker: 'A', text: 'Yes, here is your mango cup with bright sprinkles!' },
      { id: 'dlg-p2-1-t6', speaker: 'B', text: 'Thank you! It looks yummy!' },
    ],
  },
  {
    id: 'dlg-p2-2',
    level: 'P2',
    number: 2,
    title: 'Asking a Teacher for Help',
    setting: 'In the classroom before lessons',
    focusSkill: 'Polite attention-getters ("Excuse me"), clear th/r/l sounds, and calm pacing.',
    roleA: 'Student',
    roleB: 'Miss Chan',
    turns: [
      { id: 'dlg-p2-2-t1', speaker: 'A', text: 'Excuse me, Miss Chan. May I ask you a question?' },
      { id: 'dlg-p2-2-t2', speaker: 'B', text: 'Yes, of course! What do you need help with?' },
      { id: 'dlg-p2-2-t3', speaker: 'A', text: 'I dropped my pencil case, and my blue ruler is missing.' },
      { id: 'dlg-p2-2-t4', speaker: 'B', text: 'Let us look under your desk first. Did you check your school bag?' },
      { id: 'dlg-p2-2-t5', speaker: 'A', text: 'Oh, here it is inside my front pocket! Sorry to trouble you.' },
      { id: 'dlg-p2-2-t6', speaker: 'B', text: 'No problem at all! I am glad you found it.' },
    ],
  },

  // Primary 3
  {
    id: 'dlg-p3-1',
    level: 'P3',
    number: 1,
    title: 'At a Local Cafe',
    setting: 'Ordering food and asking for less ice',
    focusSkill: 'Clear food vocabulary, polite drink customisation, and steady comma pauses.',
    roleA: 'Waiter',
    roleB: 'Customer',
    turns: [
      { id: 'dlg-p3-1-t1', speaker: 'A', text: 'Hello! Are you ready to order your lunch?' },
      { id: 'dlg-p3-1-t2', speaker: 'B', text: 'Yes, please! I would like toasted ham and egg sandwiches.' },
      { id: 'dlg-p3-1-t3', speaker: 'A', text: 'Good choice! What would you like to drink with that?' },
      { id: 'dlg-p3-1-t4', speaker: 'B', text: 'May I have an iced lemon tea, please?' },
      { id: 'dlg-p3-1-t5', speaker: 'A', text: 'Certainly. Would you like regular ice and sugar?' },
      { id: 'dlg-p3-1-t6', speaker: 'B', text: 'Could I have less ice and less sweet, please?' },
      { id: 'dlg-p3-1-t7', speaker: 'A', text: 'No problem! Your toast and iced lemon tea will be ready soon.' },
      { id: 'dlg-p3-1-t8', speaker: 'B', text: 'Thank you very much! I appreciate your help.' },
    ],
  },
  {
    id: 'dlg-p3-2',
    level: 'P3',
    number: 2,
    title: 'At the Movie Cinema',
    setting: 'Buying movie tickets and snacks',
    focusSkill: 'Clear numbers, choice questions, and natural expression at the ticket counter.',
    roleA: 'Ticket Clerk',
    roleB: 'Student',
    turns: [
      { id: 'dlg-p3-2-t1', speaker: 'A', text: 'Good afternoon! Which movie would you like to watch today?' },
      { id: 'dlg-p3-2-t2', speaker: 'B', text: "Hello! Two tickets for Panda Adventure at three o'clock, please." },
      { id: 'dlg-p3-2-t3', speaker: 'A', text: 'Let me check. Would you prefer seats in the middle row?' },
      { id: 'dlg-p3-2-t4', speaker: 'B', text: 'Yes, the middle row sounds great, not too close to the screen.' },
      { id: 'dlg-p3-2-t5', speaker: 'A', text: 'Got it! Would you like sweet popcorn or salty popcorn?' },
      { id: 'dlg-p3-2-t6', speaker: 'B', text: 'One small bag of sweet popcorn and two bottles of water, please.' },
      { id: 'dlg-p3-2-t7', speaker: 'A', text: 'Here are your tickets for House Two. Enjoy the show!' },
      { id: 'dlg-p3-2-t8', speaker: 'B', text: 'Thank you! We are so excited!' },
    ],
  },

  // Primary 4
  {
    id: 'dlg-p4-1',
    level: 'P4',
    number: 1,
    title: 'Catching a Bus in Hong Kong',
    setting: 'At a busy bus stop',
    focusSkill: 'Clear route numbers, smooth phrasing, and natural question intonation.',
    roleA: 'Passenger',
    roleB: 'Friendly Local',
    turns: [
      { id: 'dlg-p4-1-t1', speaker: 'A', text: 'Excuse me! Does bus 960 go to Causeway Bay from this stop?' },
      { id: 'dlg-p4-1-t2', speaker: 'B', text: 'Yes, it stops right here! Wait in the middle line for the double-decker.' },
      { id: 'dlg-p4-1-t3', speaker: 'A', text: 'Thank you! About how long does the ride take in the afternoon?' },
      { id: 'dlg-p4-1-t4', speaker: 'B', text: 'It usually takes twenty-five minutes if the tunnel traffic moves smoothly.' },
      { id: 'dlg-p4-1-t5', speaker: 'A', text: 'Should I tap my Octopus card when I get on the bus?' },
      { id: 'dlg-p4-1-t6', speaker: 'B', text: 'Yes, tap it at the front reader, and you can sit upstairs for a nice view.' },
      { id: 'dlg-p4-1-t7', speaker: 'A', text: 'That is super helpful! Oh, I think our bus is arriving now.' },
      { id: 'dlg-p4-1-t8', speaker: 'B', text: 'Have a pleasant ride! Remember to press the red bell before your stop.' },
    ],
  },
  {
    id: 'dlg-p4-2',
    level: 'P4',
    number: 2,
    title: 'At the School Medical Room',
    setting: 'Checking a scraped knee after PE',
    focusSkill: 'Past-tense -ed endings (tripped, scraped) and clear explanation of symptoms.',
    roleA: 'School Nurse',
    roleB: 'Student',
    turns: [
      { id: 'dlg-p4-2-t1', speaker: 'A', text: 'Come in and have a seat. What happened during PE lesson?' },
      { id: 'dlg-p4-2-t2', speaker: 'B', text: 'Hi, Miss Wong. I tripped on the playground track and scraped my left knee.' },
      { id: 'dlg-p4-2-t3', speaker: 'A', text: 'Let me take a look. Does your ankle hurt when you move your foot?' },
      { id: 'dlg-p4-2-t4', speaker: 'B', text: 'No, my ankle feels fine, but my knee stings a little bit.' },
      { id: 'dlg-p4-2-t5', speaker: 'A', text: 'That is good news. I will wash it gently and put on a clean plaster.' },
      { id: 'dlg-p4-2-t6', speaker: 'B', text: 'Thank you, Miss Wong. Should I rest on the bench for the rest of PE?' },
      { id: 'dlg-p4-2-t7', speaker: 'A', text: 'Yes, please take it easy today and drink plenty of warm water.' },
      { id: 'dlg-p4-2-t8', speaker: 'B', text: 'Okay, I will be careful when I walk back to my classroom.' },
    ],
  },

  // Primary 5
  {
    id: 'dlg-p5-1',
    level: 'P5',
    number: 1,
    title: 'Asking for & Giving Directions',
    setting: 'From MTR Exit B to the Public Library',
    focusSkill: 'Clear directional landmarks, consonant clusters, and confident, steady pacing.',
    roleA: 'Visitor',
    roleB: 'Local Student',
    turns: [
      { id: 'dlg-p5-1-t1', speaker: 'A', text: 'Excuse me, could you tell me how to walk from this MTR exit to the public library?' },
      { id: 'dlg-p5-1-t2', speaker: 'B', text: 'Sure! Walk straight out of Exit B, then turn left at the pedestrian crossing.' },
      { id: 'dlg-p5-1-t3', speaker: 'A', text: 'Okay, straight from Exit B and turn left. What landmark should I look for next?' },
      { id: 'dlg-p5-1-t4', speaker: 'B', text: 'You will pass a bright bakery and a green postbox on your right.' },
      { id: 'dlg-p5-1-t5', speaker: 'A', text: 'Got it! Is the library right next to the postbox?' },
      { id: 'dlg-p5-1-t6', speaker: 'B', text: 'Almost! Cross the next street, and the tall glass library building is beside the park.' },
      { id: 'dlg-p5-1-t7', speaker: 'A', text: 'About how many minutes will it take on foot?' },
      { id: 'dlg-p5-1-t8', speaker: 'B', text: 'Only about five minutes at a steady pace. You cannot miss it!' },
    ],
  },
  {
    id: 'dlg-p5-2',
    level: 'P5',
    number: 2,
    title: 'Lost & Found Counter',
    setting: 'Reporting a missing jacket at an MTR station',
    focusSkill: 'Descriptive details, crisp final consonants, and clear multi-syllable words.',
    roleA: 'Staff Member',
    roleB: 'Student',
    turns: [
      { id: 'dlg-p5-2-t1', speaker: 'A', text: 'Good afternoon, MTR Lost and Found Counter. How may I assist you?' },
      { id: 'dlg-p5-2-t2', speaker: 'B', text: 'Hello! I think I left my school windbreaker on the Island Line train twenty minutes ago.' },
      { id: 'dlg-p5-2-t3', speaker: 'A', text: 'Do not worry, we can log a report right away. What colour and size is it?' },
      { id: 'dlg-p5-2-t4', speaker: 'B', text: 'It is dark navy blue with white stripes on the sleeves, medium size.' },
      { id: 'dlg-p5-2-t5', speaker: 'A', text: 'Did it have your name tag or any items inside the zipped pockets?' },
      { id: 'dlg-p5-2-t6', speaker: 'B', text: 'Yes, my English name, Daniel, is stitched inside the collar, and my library card is in the pocket.' },
      { id: 'dlg-p5-2-t7', speaker: 'A', text: 'Which station did you get off at, and which train car were you in?' },
      { id: 'dlg-p5-2-t8', speaker: 'B', text: 'I got off at Admiralty near the front escalators. Thank you so much for checking!' },
    ],
  },

  // Primary 6
  {
    id: 'dlg-p6-1',
    level: 'P6',
    number: 1,
    title: 'Family Restaurant Dinner & Food Allergy',
    setting: 'Checking ingredients with a restaurant server',
    focusSkill: 'Clear health vocabulary, polite requests, and thoughtful, expressive pacing.',
    roleA: 'Server',
    roleB: 'Student',
    turns: [
      { id: 'dlg-p6-1-t1', speaker: 'A', text: "Good evening! Welcome to Harbour Kitchen. Do you have any questions about tonight's menu?" },
      { id: 'dlg-p6-1-t2', speaker: 'B', text: 'Good evening! Yes, my younger sister has a serious peanut and sesame allergy.' },
      { id: 'dlg-p6-1-t3', speaker: 'A', text: 'Thank you for telling me right away. We take food allergies very carefully in our kitchen.' },
      { id: 'dlg-p6-1-t4', speaker: 'B', text: 'Could you please check if the steamed fish and garlic broccoli contain any nut oils?' },
      { id: 'dlg-p6-1-t5', speaker: 'A', text: 'Both dishes are steamed with fresh ginger and soy sauce, completely free of nuts and sesame.' },
      { id: 'dlg-p6-1-t6', speaker: 'B', text: 'That is a relief! Could the chef also use clean utensils so there is no cross-contact?' },
      { id: 'dlg-p6-1-t7', speaker: 'A', text: 'Absolutely. I will mark an allergy alert on your ticket and speak directly with the head chef.' },
      { id: 'dlg-p6-1-t8', speaker: 'B', text: 'We really appreciate your care! We would like to order those two dishes with steamed rice, please.' },
    ],
  },
  {
    id: 'dlg-p6-2',
    level: 'P6',
    number: 2,
    title: 'Group Project Teamwork',
    setting: 'Planning a science poster presentation',
    focusSkill: 'Collaborative phrasing, natural emphasis on key ideas, and S1 interview readiness.',
    roleA: 'Team Leader',
    roleB: 'Group Partner',
    turns: [
      { id: 'dlg-p6-2-t1', speaker: 'A', text: "Our science poster on Hong Kong's wetlands is due next Friday. How should we split the work?" },
      { id: 'dlg-p6-2-t2', speaker: 'B', text: 'Good idea to plan early! I can research the black-faced spoonbills and write the habitat facts.' },
      { id: 'dlg-p6-2-t3', speaker: 'A', text: 'Awesome! While you draft those facts, I can design the harbour map and label the mangrove zones.' },
      { id: 'dlg-p6-2-t4', speaker: 'B', text: 'Should we also include two clear photographs and a short chart on water quality?' },
      { id: 'dlg-p6-2-t5', speaker: 'A', text: 'Definitely! If you gather the water chart by Wednesday, we can assemble the poster together at lunch.' },
      { id: 'dlg-p6-2-t6', speaker: 'B', text: "That works for me. Who will present the conclusion during Friday's oral presentation?" },
      { id: 'dlg-p6-2-t7', speaker: 'A', text: 'Let us divide the speaking parts evenly so both of us answer questions confidently.' },
      { id: 'dlg-p6-2-t8', speaker: 'B', text: 'Agreed! Let us rehearse our timing tomorrow after school so we sound smooth and natural.' },
    ],
  },
];

export function getDialoguesForLevel(level: Level): PartnerDialogue[] {
  return PARTNER_DIALOGUES.filter((d) => d.level === level);
}
