// What the games ask besides maths: [question, answer], and what else is good to know on the next line of the answer.
// Two others stand beside each answer, so no answer may fit another question in its list.
// he/facts.ts has the same in Hebrew, in the same order.

export type Fact = [ask: string, answer: string];

export const BODY: Fact[] = [
  ["What pumps blood round the body?", "Heart"], ["Where does oxygen get into the blood?", "Lungs"], ["Which organ makes urine?", "Kidneys"],
  ["Which organ makes bile?", "Liver\nBile helps to break down fat"], ["Which organ makes insulin?", "Pancreas\nInsulin takes sugar out of the blood"],
  ["Where is food mixed with acid?", "Stomach"], ["Where does most food get into the blood?", "Small intestine"], ["What is your largest organ?", "Skin"],
  ["Which blood cells carry oxygen?", "Red blood cells"], ["Which blood cells fight germs?", "White blood cells"], ["What makes blood clot?", "Platelets"],
  ["What joins muscle to bone?", "Tendons"], ["What joins bone to bone?", "Ligaments"], ["What is the longest bone?", "Femur\nIt is in your thigh"],
  ["What takes blood away from the heart?", "Arteries"], ["What brings blood back to the heart?", "Veins"], ["Which nerves run down inside your back?", "Spinal cord"],
  ["What holds the DNA in a cell?", "Nucleus"], ["Where does a cell get its energy from food?", "Mitochondria"],
];

export const UNITS: Fact[] = [
  ["What is force measured in?", "Newtons (N)"], ["What is energy measured in?", "Joules (J)"], ["What is power measured in?", "Watts (W)\nOne joule every second"],
  ["What is voltage measured in?", "Volts (V)"], ["What is electric current measured in?", "Amperes (A)"], ["What is resistance measured in?", "Ohms (Ω)\nVolts divided by amperes"],
  ["What is frequency measured in?", "Hertz (Hz)\nHow many times a second"], ["What is pressure measured in?", "Pascals (Pa)\nOne newton on every square metre"],
  ["What is electric charge measured in?", "Coulombs (C)"], ["What is loudness measured in?", "Decibels (dB)"], ["What is speed measured in?", "Metres per second (m/s)"],
  ["What do scientists measure temperature in?", "Kelvins (K)\n0 °C is 273.15 K"],
];

export const CAPITALS = ([
  ["Australia", "Canberra"], ["Canada", "Ottawa"], ["Turkey", "Ankara"], ["Brazil", "Brasília"], ["Switzerland", "Bern"], ["New Zealand", "Wellington"], ["Morocco", "Rabat"],
  ["Vietnam", "Hanoi"], ["Nigeria", "Abuja"], ["Pakistan", "Islamabad"], ["Norway", "Oslo"], ["Sweden", "Stockholm"], ["Finland", "Helsinki"], ["Iceland", "Reykjavik"],
  ["Ireland", "Dublin"], ["Portugal", "Lisbon"], ["Poland", "Warsaw"], ["Hungary", "Budapest"], ["Austria", "Vienna"], ["Greece", "Athens"], ["Egypt", "Cairo"], ["Kenya", "Nairobi"],
  ["Ethiopia", "Addis Ababa"], ["Japan", "Tokyo"], ["South Korea", "Seoul"], ["Thailand", "Bangkok"], ["Mongolia", "Ulaanbaatar"], ["Argentina", "Buenos Aires"], ["Peru", "Lima"],
  ["Chile", "Santiago"], ["Colombia", "Bogotá"], ["Cuba", "Havana"],
] as const).map(([country, city]): Fact => [`Capital of ${country}`, city]);

export const YEARS: Fact[] = [
  ["The Battle of Hastings", "1066"], ["The Magna Carta", "1215"], ["The fall of Constantinople", "1453"], ["Columbus reaches America", "1492"], ["The US Declaration of Independence", "1776"],
  ["The French Revolution begins", "1789"], ["The first flight of the Wright brothers", "1903"], ["The Titanic sinks", "1912"], ["World War I begins", "1914"], ["World War I ends", "1918"],
  ["World War II begins in Europe", "1939"], ["World War II ends", "1945"], ["Mount Everest is climbed for the first time", "1953"], ["The first person in space", "1961\nYuri Gagarin"],
  ["The first people on the Moon", "1969\nNeil Armstrong and Buzz Aldrin"], ["The Berlin Wall falls", "1989"], ["The Soviet Union breaks up", "1991"], ["Nelson Mandela becomes president", "1994"],
];

export const WORDS = ([
  ["Ambiguous", "having two meanings"], ["Reluctant", "not keen to do it"], ["Scarce", "too few to go round"], ["Inevitable", "sure to happen"], ["Vivid", "bright and clear"],
  ["Fragile", "easy to break"], ["Abundant", "more than enough"], ["Hostile", "unfriendly"], ["Brief", "short"], ["Ancient", "very old"], ["Genuine", "real, not fake"], ["Rapid", "fast"],
  ["Diligent", "hard-working"], ["Obsolete", "no longer used"], ["Sceptical", "full of doubt"], ["Furious", "very angry"], ["Drowsy", "nearly asleep"], ["Mutual", "shared by both"],
  ["Transparent", "see-through"], ["Generous", "happy to give"],
] as const).map(([word, meaning]): Fact => [`${word} means…`, meaning]);
