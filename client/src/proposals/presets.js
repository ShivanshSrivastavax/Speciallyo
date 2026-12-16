export const letterThemes = [
  { id: 'rose', label: 'Rose' },
  { id: 'garden', label: 'Garden' },
  { id: 'golden', label: 'Golden Hour' },
  { id: 'midnight', label: 'Midnight' },
];

export const letterTemplates = [
  {
    id: 'classic-letter',
    name: 'Classic Letter',
    description: 'A simple note that leads straight to the question.',
    question: 'Would you go on a date with me?',
    intro: '',
    example: 'I still think about the afternoon we got caught in the rain and stayed out anyway. I’d like another day like that with you.',
    theme: 'rose',
    followUpType: 'letter_only',
  },
  {
    id: 'our-story',
    name: 'Our Story',
    description: 'Start with a first meeting or a favorite shared memory.',
    question: 'Ready for our next adventure together?',
    intro: 'I still remember the first thing that made us both laugh. Since then, the little moments with you have become my favorite part of the day.',
    theme: 'garden',
    followUpType: 'letter_only',
  },
  {
    id: 'date-invitation',
    name: 'Date Invitation',
    description: 'Ask them out and let them suggest a time and place.',
    question: 'Would you go on a date with me?',
    intro: 'I’d love an evening to catch up, eat something good, and get to know you better.',
    theme: 'golden',
    followUpType: 'date_plan',
  },
  {
    id: 'big-question',
    name: 'Big Question',
    description: 'An intimate letter for a question you’ll both remember.',
    question: 'Will you marry me?',
    intro: 'When I picture the years ahead, you’re in all the parts I look forward to. There’s something I’ve been waiting to ask you.',
    theme: 'midnight',
    followUpType: 'letter_only',
  },
];

export const getLetterTheme = (id) => letterThemes.find((theme) => theme.id === id) ?? letterThemes[0];
export const getLetterTemplate = (id) => letterTemplates.find((template) => template.id === id) ?? letterTemplates[0];
export const templatePath = (id) => `/create?template=${id}`;
