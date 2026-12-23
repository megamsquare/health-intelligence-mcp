export interface EvalQuestion {
  question: string;
  /** Matches the URL of any page that answers the question. Absent when nothing in the library should. */
  answeredBy?: RegExp;
}

export const QUESTIONS: EvalQuestion[] = [
  // Keyword style
  { question: 'cholera', answeredBy: /cholera/ },
  { question: 'malaria prevention', answeredBy: /malaria/ },
  { question: 'high blood pressure', answeredBy: /high-blood-pressure/ },
  { question: 'sickle cell disease', answeredBy: /sickle-cell/ },
  { question: 'lassa fever symptoms', answeredBy: /lassa/ },
  { question: 'typhoid', answeredBy: /typhoid/ },
  // The way a patient would ask
  { question: 'how can I protect my baby from malaria', answeredBy: /malaria/ },
  { question: 'what are the signs of a stroke', answeredBy: /stroke/ },
  { question: 'my face is drooping on one side and my arm is weak', answeredBy: /stroke/ },
  { question: 'why do I keep needing to pee and feel thirsty all the time', answeredBy: /diabetes/ },
  { question: 'can I get HIV from sharing food or kissing', answeredBy: /hiv/ },
  { question: 'how do people catch Lassa fever', answeredBy: /lassa/ },
  { question: 'rats in my house can they make me sick', answeredBy: /lassa/ },
  { question: 'my child has a very high temperature what should I do', answeredBy: /fever-in-children|malaria/ },
  { question: 'coughing for more than three weeks and sweating at night', answeredBy: /\/tb\/|tuberculosis/ },
  { question: 'it burns when I urinate', answeredBy: /urinary-tract/ },
  { question: 'chest pain spreading to my left arm', answeredBy: /heart-attack|heart-disease/ },
  { question: 'is sickle cell passed from parents to children', answeredBy: /sickle-cell/ },
  { question: 'swollen feet and bad headache while pregnant', answeredBy: /pre-eclampsia/ },
  { question: 'watery stool after drinking dirty water', answeredBy: /cholera|diarrhoea|food-poisoning|typhoid/ },
  { question: 'a dog bit me am I in danger', answeredBy: /rabies/ },
  { question: 'heavy periods and lumps in the womb', answeredBy: /fibroids/ },
  { question: 'lump in my breast', answeredBy: /breast-cancer/ },
  { question: 'always tired and looking pale', answeredBy: /iron-deficiency|sickle-cell/ },
  { question: 'stiff neck, fever and bright light hurts', answeredBy: /mening/ },
  { question: 'how is hepatitis B spread', answeredBy: /hepatitis-b/ },
  { question: 'my throat is closing after eating groundnuts', answeredBy: /anaphylaxis/ },
  { question: 'how to know if a child is dehydrated', answeredBy: /dehydration|diarrhoea|cholera/ },
  { question: 'I feel hopeless and have no interest in anything', answeredBy: /depression/ },
  { question: 'what can I do to lower my BP', answeredBy: /high-blood-pressure/ },
  // Nothing in the library answers these
  { question: 'who won the premier league' },
  { question: 'how do I renew my passport in Lagos' },
  { question: 'best phone to buy under 200000 naira' },
  { question: 'how to change a car tyre' },
];
