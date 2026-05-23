export interface MaterialSuggestion {
  name: string;
  unit: string;
  budgetCode: string; // e.g. "АР", "КЖ", "ЭС", "ОВ", "ВК", "ГП", "КМ"
}

export const MATERIAL_SUGGESTIONS: MaterialSuggestion[] = [
  // Bricks and masonry
  { name: 'Кирпич рядовой полнотелый М-150', unit: 'шт', budgetCode: 'АР' },
  { name: 'Кирпич силикатный утолщенный', unit: 'шт', budgetCode: 'АР' },
  { name: 'Кирпич облицовочный красный', unit: 'шт', budgetCode: 'АР' },
  { name: 'Газобетонные блоки D500 600х300х200', unit: 'м3', budgetCode: 'АР' },
  { name: 'Пазогребневая плита влагостойкая (ПГП)', unit: 'шт', budgetCode: 'АР' },

  // Reinforcement and metals
  { name: 'Арматура рифленая А500С d12', unit: 'т', budgetCode: 'КЖ' },
  { name: 'Арматура рифленая А500С d10', unit: 'т', budgetCode: 'КЖ' },
  { name: 'Арматура гладкая А240 d8', unit: 'т', budgetCode: 'КЖ' },
  { name: 'Проволока вязальная 1.2мм', unit: 'кг', budgetCode: 'КЖ' },
  { name: 'Сетка сварная арматурная 100х100х4', unit: 'м2', budgetCode: 'КЖ' },
  { name: 'Швеллер стальной №14П', unit: 'т', budgetCode: 'КМ' },
  { name: 'Уголок стальной равнополочный 50х50х5', unit: 'т', budgetCode: 'КМ' },

  // Concrete and Mortars
  { name: 'Бетон товарный М-300 В22.5 F150 W6', unit: 'м3', budgetCode: 'КЖ' },
  { name: 'Бетон товарный М-350 В25 F200 W8', unit: 'м3', budgetCode: 'КЖ' },
  { name: 'Раствор цементный кладочный М-150', unit: 'м3', budgetCode: 'АР' },
  { name: 'Цемент М-500 в мешках по 50 кг', unit: 'упак', budgetCode: 'КЖ' },
  { name: 'Пескобетон М-300 в мешках 40 кг', unit: 'упак', budgetCode: 'АР' },

  // Lumber
  { name: 'Доска обрезная сосна 50х150х6000', unit: 'м3', budgetCode: 'КЖ' },
  { name: 'Доска обрезная сосна 25х100х6000', unit: 'м3', budgetCode: 'КЖ' },
  { name: 'Брус сосновый обрезной 100х100х6000', unit: 'м3', budgetCode: 'КЖ' },
  { name: 'Фанера ламинированная ФОФ 18мм', unit: 'м2', budgetCode: 'КЖ' },

  // Electricals
  { name: 'Кабель силовой ВВГнг-LS 3х2.5', unit: 'м', budgetCode: 'ЭС' },
  { name: 'Кабель силовой ВВГнг-LS 3х1.5', unit: 'м', budgetCode: 'ЭС' },
  { name: 'Провод ПВ-3 (ПуГВ) 1х4 желто-зеленый', unit: 'м', budgetCode: 'ЭС' },
  { name: 'Гофротруба ПВХ d20 с протяжкой', unit: 'м', budgetCode: 'ЭС' },
  { name: 'Подрозетник Schneider Electric для бетона', unit: 'шт', budgetCode: 'ЭС' },
  { name: 'Автоматический выключатель iK60N 1P 16A C', unit: 'шт', budgetCode: 'ЭС' },

  // Water, HVAC, Plumbing
  { name: 'Труба полипропиленовая d25 армированная', unit: 'м', budgetCode: 'ВК' },
  { name: 'Труба полипропиленовая d20 для холодного водоснабжения', unit: 'м', budgetCode: 'ВК' },
  { name: 'Труба канализационная ПВХ d110 L=2000', unit: 'шт', budgetCode: 'ВК' },
  { name: 'Радиатор отопления секционный биметаллический Rifar 500', unit: 'шт', budgetCode: 'ОВ' },
  { name: 'Фитинг полипропиленовый муфта d25', unit: 'шт', budgetCode: 'ВК' },

  // Finishing materials
  { name: 'Гипсокартон КНАУФ влагостойкий ГСП-Н2 12.5мм', unit: 'шт', budgetCode: 'АР' },
  { name: 'Шпатлевка полимерная Ветонит LR+ 20кг', unit: 'упак', budgetCode: 'АР' },
  { name: 'Штукатурка гипсовая Ротбанд 30кг', unit: 'упак', budgetCode: 'АР' },
  { name: 'Грунтовка глубокого проникновения Ceresit CT 17 10л', unit: 'л', budgetCode: 'АР' },
  { name: 'Профиль направляющий КНАУФ ПН 28х27 3м', unit: 'шт', budgetCode: 'АР' },
];

/**
 * Searches for matches in the material dictionary based on user input.
 * Supports smart cyrillic translit or fuzzy character mapping if needed.
 */
export function getMaterialSuggestions(input: string): MaterialSuggestion[] {
  if (!input || input.trim().length === 0) return [];

  const lowerInput = input.toLowerCase().trim();

  // Primary filtering
  return MATERIAL_SUGGESTIONS.filter(item => {
    return item.name.toLowerCase().includes(lowerInput) ||
           lowerInput.includes(item.name.toLowerCase()) ||
           // Match parts of words (e.g. "кирп" matches "Кирпич...")
           item.name.toLowerCase().split(' ').some(word => word.startsWith(lowerInput));
  }).slice(0, 5); // Limit to top 5 hits
}
