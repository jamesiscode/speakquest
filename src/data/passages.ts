import type { Level, Passage } from '../types/readAloud';

export const LEVEL_INFO: Record<
  Level,
  {
    label: string;
    fullName: string;
    guidance: string;
  }
> = {
  P1: {
    label: 'P1',
    fullName: 'Primary 1',
    guidance: 'Simple phonics words, clear short vowels, and steady reading one sentence at a time.',
  },
  P2: {
    label: 'P2',
    fullName: 'Primary 2',
    guidance: 'Everyday sentences, crisp -s endings, and cheerful question and exclamation tones.',
  },
  P3: {
    label: 'P3',
    fullName: 'Primary 3',
    guidance: 'Clear final consonants (-s, -t, -d) and steady sentence pauses.',
  },
  P4: {
    label: 'P4',
    fullName: 'Primary 4',
    guidance: 'Lively expression, smooth phrasing, and natural question tone.',
  },
  P5: {
    label: 'P5',
    fullName: 'Primary 5',
    guidance: 'Confident pacing, consonant clusters, and expressive storytelling.',
  },
  P6: {
    label: 'P6',
    fullName: 'Primary 6',
    guidance: 'Expressive dialogue shifts, complex punctuation pauses, and S1 interview readiness.',
  },
};

export const PASSAGES: Passage[] = [
  {
    id: 'p1-1',
    level: 'P1',
    number: 1,
    title: 'My Red School Bag',
    topic: 'Primary 1 Classroom',
    focusSkill: 'Short vowel sounds and crisp word endings in bag, pen, map, snack, and sits.',
    text: 'I have a big red bag. In my bag, I see a pen, a map, and a snack box. Tim sits next to me at school. Let us read!',
  },
  {
    id: 'p1-2',
    level: 'P1',
    number: 2,
    title: 'Sunny Kowloon Park',
    topic: 'After-School Play',
    focusSkill: 'Clear beginning blends and crisp endings in six, pink, ducks, pond, and bus.',
    text: 'It is a sunny day at Kowloon Park. I see six pink ducks in the pond. A small dog runs on the grass. Look, a red bus!',
  },
  {
    id: 'p1-3',
    level: 'P1',
    number: 3,
    title: 'Fun at the Toy Shop',
    topic: 'Weekend Family Walk',
    focusSkill: 'Clear short vowels and crisp final sounds in toy, shop, pink, doll, and drum.',
    text: 'Mum and I go to a toy shop in Mong Kok. I see a pink doll and a big blue drum. A cute toy frog sits on a box. What fun!',
  },
  {
    id: 'p2-1',
    level: 'P2',
    number: 1,
    title: 'Breakfast at the Cafe',
    topic: 'Daily Life in Hong Kong',
    focusSkill: 'Clean -s endings in drinks and smiles, plus a gentle rising tone on the question.',
    text: 'Every Saturday, Mum and I walk to a cosy cafe near our flat. I order a warm pineapple bun and sweet milk tea. Mum drinks hot lemon water and smiles at me. What do you like to eat for breakfast?',
  },
  {
    id: 'p2-2',
    level: 'P2',
    number: 2,
    title: 'Ding Ding Tram Ride',
    topic: 'Hong Kong Island Streets',
    focusSkill: 'Steady pauses at commas and bright, lively energy on the exclamation.',
    text: 'Clang, clang! Uncle Ben and I climb onto the tall green tram in Wan Chai. We sit upstairs by the front window and watch red taxis pass below. Cool wind blows across my face. Riding the tram is so exciting!',
  },
  {
    id: 'p2-3',
    level: 'P2',
    number: 3,
    title: 'Picnic in Sai Kung',
    topic: 'Outdoor Weekend',
    focusSkill: 'Clear -s endings in trees, sandwiches, kites, and lively exclamation tone.',
    text: 'On Sunday afternoon, Amy and her brother visit a sunny park in Sai Kung. They sit under tall green trees and eat cheese sandwiches. Soon, colourful kites fly high in the bright sky. Look at the puppy chasing its red ball!',
  },
  {
    id: 'p3-1',
    level: 'P3',
    number: 1,
    title: 'Morning Dim Sum',
    topic: 'Family Life in Kowloon',
    focusSkill: 'Crisp ending sounds in words like dumplings, tarts, cups, and smells.',
    text: 'Every Sunday morning, my family walks to a busy teahouse in Kowloon. We sit near the window and order hot shrimp dumplings, soft buns, and sweet egg tarts. My grandpa pours warm jasmine tea into tiny cups for everyone. Everything smells so delicious! Have you ever tried dim sum with your family?',
  },
  {
    id: 'p3-2',
    level: 'P3',
    number: 2,
    title: 'Riding the Star Ferry',
    topic: 'Victoria Harbour',
    focusSkill: 'Clear pauses at commas and cheerful rising tone on the exclamation.',
    text: 'Today, Class 3B takes a green and white Star Ferry across Victoria Harbour. Cool sea breezes blow through the open windows, and white waves splash gently against the wooden boat. Look at the tall glass towers shining in the bright sunlight! Soon we reach Central Pier with big smiles on our faces. What a wonderful trip!',
  },
  {
    id: 'p3-3',
    level: 'P3',
    number: 3,
    title: 'Visiting the Space Museum',
    topic: 'Tsim Sha Tsui Science Trip',
    focusSkill: 'Crisp past-tense -ed endings (visited, watched, pointed) and steady comma pauses.',
    text: 'Last Friday, Class 3A visited the Hong Kong Space Museum in Tsim Sha Tsui. First, we watched an exciting film about silver rockets and shiny stars on the huge dome screen. Then, my best friend pointed at a real space suit inside the hall. Everyone learned something amazing about our planet. Would you like to explore outer space one day?',
  },
  {
    id: 'p4-1',
    level: 'P4',
    number: 1,
    title: 'Up the Peak Tram',
    topic: 'The Peak',
    focusSkill: 'Past tense -ed endings (climbed, pulled, seemed, greeted) and question intonation.',
    text: 'Last Saturday, Leo climbed onto the famous red Peak Tram with his cousin. As the tram pulled steeply up the green hillside, tall buildings outside the window seemed to lean sideways! At the top, cool mountain air greeted them, and tiny toy-like boats crossed the sparkling blue harbour below. Would you feel brave riding up that steep track?',
  },
  {
    id: 'p4-2',
    level: 'P4',
    number: 2,
    title: 'A Visit to Tai O',
    topic: 'Lantau Island',
    focusSkill: 'Grouping descriptive phrases smoothly and pausing naturally after commas.',
    text: 'On Lantau Island, the quiet fishing village of Tai O sits right above the water. Wooden stilt houses stand on strong poles, while colourful fishing boats glide slowly past the bustling market. Friendly shopkeepers dry silver fish in the warm afternoon sun and greet visitors with cheerful waves. Why do people call Tai O the Venice of Hong Kong?',
  },
  {
    id: 'p4-3',
    level: 'P4',
    number: 3,
    title: 'Night Lights on the Tram',
    topic: 'Wan Chai to Causeway Bay',
    focusSkill: 'Past-tense -ed endings (stepped, glowed, reached), th- sounds, and smooth phrasing.',
    text: 'On Friday evening, Maya stepped onto an old wooden tram with her grandmother. As they rolled past bright shops in Wan Chai, neon signs glowed in red, gold, and blue above the busy street. Suddenly, a cool breeze swept through the window and made Maya laugh aloud. When they reached Causeway Bay, street musicians played a cheerful tune. Which Hong Kong ride do you enjoy most at night?',
  },
  {
    id: 'p5-1',
    level: 'P5',
    number: 1,
    title: 'Dragon Boat Festival',
    topic: 'Shing Mun River',
    focusSkill: 'Energetic storytelling rhythm and clear clusters in splashing, spectators, and wrapped.',
    text: 'Drums thunder across Shing Mun River as sleek wooden dragon boats race toward the finish line! Teams of rowers dip their paddles into the splashing water in perfect rhythm, while spectators cheer loudly from the crowded riverbank. Afterward, families unwrap sweet sticky rice dumplings wrapped in fragrant bamboo leaves. Which team do you think will win the golden trophy?',
  },
  {
    id: 'p5-2',
    level: 'P5',
    number: 2,
    title: 'Birds at Wetland Park',
    topic: 'Tin Shui Wai',
    focusSkill: 'Controlled, gentle pacing and expressive contrast on the warning sentence.',
    text: 'Early in the morning, mist drifts softly over the reeds at Hong Kong Wetland Park. Through binoculars, young explorers spot rare black-faced spoonbills wading gracefully in the shallow mudflats. Keep your voices whisper-quiet so we do not startle the shy birds! Every migrating bird relies on these peaceful marshes to rest during its long winter journey.',
  },
  {
    id: 'p5-3',
    level: 'P5',
    number: 3,
    title: 'Hiking Lion Rock at Dawn',
    topic: 'Kowloon Country Park',
    focusSkill: 'Clear consonant clusters (climbed, misty, sparkling, stretched) and expressive contrast.',
    text: 'Before sunrise, our scouting group climbed the rocky steps toward Lion Rock. Misty clouds swirled around the quiet pine trees while birds began chirping in the fresh morning air. When we finally reached the summit, golden sunlight stretched across Victoria Harbour and the skyscrapers sparkled far below! Everyone paused to catch their breath and admire the breathtaking view. Why do hikers say early mornings bring the finest rewards in Hong Kong?',
  },
  {
    id: 'p6-1',
    level: 'P6',
    number: 1,
    title: 'Night Market Lanterns',
    topic: 'Yau Ma Tei Heritage & S1 Prep',
    focusSkill: 'Expressive character voices in dialogue, natural pauses around quotation marks, and clear multi-syllable words.',
    text: '"Wait for me, Chloe!" called Ryan as lanterns glowed above Temple Street. Rows of colourful stalls displayed hand-painted fans, jade charms, and steaming claypot rice. A cheerful vendor chuckled and asked, "Would you like to try a crispy sesame pancake?" Chloe nodded eagerly, admiring the lively crowd around her. Although the night market bustled with noise and footsteps, it felt warm and welcoming. Before heading home on the MTR, they promised to return next month for another unforgettable evening adventure.',
  },
  {
    id: 'p6-2',
    level: 'P6',
    number: 2,
    title: 'Clean Harbour Volunteers',
    topic: 'Sai Kung Eco-Project & TSA',
    focusSkill: 'Thoughtful pacing across semicolons and commas, plus clear contrast between narration and speech.',
    text: 'At dawn, our Primary 6 eco-club gathered along Sai Kung Pier with reusable gloves and notebooks. "Remember to record every plastic bottle we collect," Miss Cheung reminded us; accuracy mattered for our science report. By noon, twelve volunteers had cleared bags of tangled rope and foam from the rocky shore. Exhausted yet proud, we watched crystal-clear ripples shimmer beside the wooden boats. Could small weekend actions truly protect Hong Kong\'s precious marine life? We believed the answer was yes!',
  },
  {
    id: 'p6-3',
    level: 'P6',
    number: 3,
    title: 'Book Fair Treasures',
    topic: 'Wan Chai Convention Centre & S1 Prep',
    focusSkill: 'Natural dialogue contrast, multi-syllable clarity (exhibitors, illustrated, imagination), and S1 interview pacing.',
    text: 'Every July, thousands of young readers stream into the Hong Kong Book Fair at Wan Chai. Last summer, Aaron wandered down crowded aisles lined with colourful science encyclopedias and illustrated mystery novels. "Have you found a story for our reading club yet?" asked his classmate Zoe, holding up a thick paperback about ancient sea explorers. Aaron grinned and showed her a pocket-sized guidebook on local harbour wildlife. Although both books looked intriguing, they promised to swap titles after the holiday. After all, sharing a great book doubles the adventure!',
  },
];

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function countPunctuation(text: string): {
  commas: number;
  periods: number;
  expressive: number;
} {
  const commas = (text.match(/,/g) ?? []).length;
  const periods = (text.match(/\./g) ?? []).length;
  const expressive = (text.match(/[?!]/g) ?? []).length;
  return { commas, periods, expressive };
}
