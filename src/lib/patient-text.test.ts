import { describe, expect, it } from 'vitest';
import { namesMedicine, patientText } from './patient-text.js';

describe('namesMedicine', () => {
  it.each([
    'Take aspirin (300mg) if you have any', 'amoxicillin twice a day', 'Artemether-lumefantrine for malaria', 'treated with metformin',
    'losartan or lisinopril', 'an insulin pump', 'you will need to take insulin', 'give 5 mg/kg', 'dolutegravir', 'trastuzumab',
  ])('finds the medicine or dose in "%s"', text => expect(namesMedicine(text)).toBe(true));

  it.each([
    'high cholesterol', 'your body does not make enough insulin', 'a blood sugar of 126 mg/dL', 'seen in April', 'a new concept',
    'equine influenza', 'l’Union africaine', 'treated with antibiotics', 'the malaria vaccine', 'lack of iron',
  ])('leaves "%s" alone', text => expect(namesMedicine(text)).toBe(false));
});

describe('patientText', () => {
  it('drops only the sentence that names a medicine', () => {
    expect(patientText('Rest and drink fluids. Take paracetamol for a fever. See a doctor if it lasts.')).toBe(
      'Rest and drink fluids. See a doctor if it lasts.'
    );
  });

  it('keeps emergency warning signs without the UK or US number', () => {
    const text = '## Immediate action required: Call 999 or go to A&E if:\nyou have chest pain\nIf symptoms are severe, call 911.';
    expect(patientText(text)).toBe(
      '## Immediate action required: Call your local emergency number or go to A&E if:\nyou have chest pain\nIf symptoms are severe, call your local emergency number.'
    );
  });

  it('replaces NHS 111 and drops its instructions', () => {
    const text = '## Urgent advice: Ask for an urgent GP appointment or get help from NHS 111 if:\na rash\nYou can call 111 or get help from 111 online .';
    expect(patientText(text)).toBe('## Urgent advice: Ask for an urgent GP appointment or get urgent medical help if:\na rash');
  });

  it.each(['Helpline: 0808 802 1221', 'Call 1-800-232-4636 for more.', 'Text 988 for support.'])('drops "%s"', line =>
    expect(patientText(line)).toBe('')
  );

  it('keeps counts that look like emergency numbers', () => {
    expect(patientText('There were 1,999 cases in 112 countries.')).toBe('There were 1,999 cases in 112 countries.');
  });

  it('keeps the auto-injector advice without the medicine', () => {
    expect(patientText('Use an adrenaline auto-injector (such as an EpiPen) if you have one.')).toBe('Use an auto-injector if you have one.');
  });
});
