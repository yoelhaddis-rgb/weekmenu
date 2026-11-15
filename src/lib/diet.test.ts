import { describe, expect, it } from 'vitest';
import { loadIngredients, loadRecipes } from './data';
import { allowsRecipe, parseDiet } from './diet';
import { getDemoMenu } from './demo';

describe('dieet uit ingrediënten', () => {
  const ingredients = loadIngredients();
  const recipes = loadRecipes();
  const cat = (id: string) => ingredients[id].categorie;
  it('sluit elk vleesrecept uit, ook bij een onjuiste vegetarische vlag', () => {
    const meat = recipes.filter(r => r.ingredienten.some(l => cat(l.id) === 'vlees'));
    expect(meat.length).toBeGreaterThan(0);
    for (const r of meat) expect(allowsRecipe({...r, vegetarisch:true}, ingredients, 'pescotarisch'), r.id).toBe(false);
  });
  it('laat vis en gerechten zonder vlees of vis toe; vegetarisch sluit vis uit', () => {
    for (const r of recipes) {
      const meat = r.ingredienten.some(l => cat(l.id) === 'vlees');
      const fish = r.ingredienten.some(l => cat(l.id) === 'vis');
      expect(allowsRecipe(r, ingredients, 'pescotarisch')).toBe(!meat);
      expect(allowsRecipe(r, ingredients, 'vegetarisch')).toBe(!meat && !fish);
    }
  });
  it('laat een onbekend ingrediënt niet door een dieetfilter', () => {
    expect(allowsRecipe({...recipes[0], ingredienten:[{id:'onbekend',hoeveelheid:1}]}, ingredients, 'pescotarisch')).toBe(false);
  });
  it('valideert querywaarden', () => {
    expect(parseDiet(['pescotarisch','vegetarisch'])).toBe('pescotarisch');
    expect(parseDiet('__proto__')).toBe('alles');
  });
  it('rekent uitsluitend met toegestane recepten en scheidt de cache', () => {
    const menu = getDemoMenu([], '2026-10-06', 3, 2, 'pescotarisch')!;
    expect(menu).not.toBeNull();
    for (const o of menu.options) for (const id of o.recipeIds) expect(allowsRecipe(recipes.find(r=>r.id===id)!, ingredients,'pescotarisch')).toBe(true);
    expect(menu).not.toBe(getDemoMenu([], '2026-10-06',3,2));
    expect(getDemoMenu(['nederlands'], '2026-10-06',6,2,'vegetarisch')).toBeNull();
  });
});

it('bewaart het dieet in recept- en mandjenavigatie', async () => {
  const { pickHref } = await import('./recipe-detail');
  for (const path of ['/demo/kies','/demo/mandje','/demo/recept/test']) {
    const query = new URL(pickHref(path, ['a','b'],4,'pescotarisch'), 'http://local').searchParams;
    expect(query.get('dieet')).toBe('pescotarisch');
    expect(query.getAll('r')).toEqual(['a','b']);
    expect(query.get('p')).toBe('4');
  }
});
