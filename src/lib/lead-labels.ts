import coatings from '../content/coatings.json' with { type: 'json' };

const coatingTitles = new Map(coatings.map(({ id, title }) => [id, title]));

export const coatingTitle = (id: string) => coatingTitles.get(id);
export const formTitle = (form: 'calc' | 'call') => form === 'calc' ? 'Расчёт объекта' : 'Обратный звонок';
