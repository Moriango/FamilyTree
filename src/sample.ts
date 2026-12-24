import type { Person } from './types'

export function samplePeople(): Person[] {
  const note = 'Fictional sample. Replace this tree with your own family.'
  return [
    person('rosa', 'Rosa Alvarez', 'woman', 1938, null, ['hector', 'samuel'], [], 'Kept the family stories. After Hector died, she married Samuel. Both marriages stay on the chart.', note),
    person('samuel', 'Samuel Ortiz', 'man', 1942, null, ['rosa'], [], 'Rosa\'s later husband. He is not a replacement for Hector.', note),
    person('hector', 'Hector Alvarez', 'man', 1936, 2014, ['rosa'], [], 'Worked the early shift and still made Sunday lunch.', note),
    person('margaret', 'Margaret Chen', 'woman', 1940, null, ['robert'], [], 'Taught third grade for thirty years.', note),
    person('robert', 'Robert Chen', 'man', 1937, null, ['margaret'], [], 'Fixed radios, then laptops, then whatever the neighbors brought over.', note),
    person('elena', 'Elena Rivera', 'woman', 1962, null, ['david'], ['rosa', 'hector'], 'Moved across the country and called home every Sunday.', note),
    person('david', 'David Chen', 'man', 1960, null, ['elena'], ['margaret', 'robert'], 'Built bookshelves for every room in the house.', note),
    person('luis', 'Luis Alvarez', 'man', 1965, null, ['nina'], ['rosa', 'hector'], 'Elena\'s brother. Brings the loud laugh to every reunion.', note),
    person('nina', 'Nina Alvarez', 'woman', 1966, null, ['luis'], [], 'Married into the Alvarez family and organizes the reunions.', note),
    person('alex', 'Alex Rivera', 'unspecified', 1990, null, ['jordan'], ['elena', 'david'], 'This card is the sample "you." Add yourself and mark This is me.', note, true),
    person('maya', 'Maya Rivera', 'woman', 1992, null, [], ['elena', 'david'], 'Alex\'s sister. Keeps the photo albums.', note),
    person('jordan', 'Jordan Blake', 'unspecified', 1990, null, ['alex'], [], 'Alex\'s spouse. No parents are recorded in the sample, so the chart places Jordan beside Alex.', note),
    person('sofia', 'Sofia Alvarez', 'woman', 1994, null, [], ['luis', 'nina'], 'Luis and Nina\'s daughter. Alex\'s first cousin.', note),
    person('sam', 'Sam Rivera', 'unspecified', 2018, null, [], ['alex', 'jordan'], 'Alex and Jordan\'s child.', note),
    person('lucia', 'Lucia Ortiz', 'woman', 1972, null, [], ['rosa', 'samuel'], 'Rosa and Samuel\'s daughter from the later marriage.', note),
  ]
}

function person(
  id: string,
  name: string,
  gender: Person['gender'],
  birthYear: number | null,
  deathYear: number | null,
  spouseIds: string[],
  parentIds: string[],
  bio: string,
  fallback: string,
  isMe = false,
): Person {
  return {
    id,
    name,
    bio: `${bio} ${fallback}`,
    gender,
    birthday: null,
    birthYear,
    deathDate: null,
    deathYear,
    photo: null,
    parentIds,
    spouseIds,
    isMe,
  }
}
