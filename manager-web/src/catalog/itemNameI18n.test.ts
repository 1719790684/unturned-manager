import { describe, it, expect } from 'vitest';
import { translateItemName, matchesItem } from './itemNameI18n.js';
import { ITEM_CATALOG } from './itemCatalog.js';

describe('物品名称翻译', () => {
  it('拆分已有的「中文 · 英文」格式', () => {
    const r = translateItemName('Eaglefire突击步枪 · Eaglefire');
    expect(r.zh).toBe('Eaglefire突击步枪');
    expect(r.en).toBe('Eaglefire');
    expect(r.translated).toBe(true);
  });

  it('精确词典翻译常见物资', () => {
    expect(translateItemName('Bandage').zh).toBe('绷带');
    expect(translateItemName('Medkit').zh).toBe('医药箱');
    expect(translateItemName('Military Magazine').zh).toBe('军用步枪弹匣');
    expect(translateItemName('Canned Beans').zh).toBe('罐装豆子');
  });

  it('词根组合翻译（颜色 + 材质 + 部件）', () => {
    expect(translateItemName('Maple Barricade').zh).toBe('枫木路障');
    expect(translateItemName('Red Shirt').zh).toBe('红色衬衫');
    expect(translateItemName('Metal Helmet').zh).toBe('金属头盔');
  });

  it('专有名词保留原文，其它词翻译', () => {
    const r = translateItemName('Elver2 Mystery');
    expect(r.translated).toBe(true);
    expect(r.zh.toLowerCase()).toContain('elver2');
    expect(r.zh).toContain('神秘');
  });

  it('完全无法翻译时保留英文原名', () => {
    const r = translateItemName('XYZ');
    expect(r.translated).toBe(false);
    expect(r.zh).toBe('XYZ');
  });

  it('整库覆盖率：至少 30% 物品翻译出中文', () => {
    let translated = 0;
    for (const item of ITEM_CATALOG) {
      if (translateItemName(item.name).translated) translated++;
    }
    const rate = translated / ITEM_CATALOG.length;
    expect(rate).toBeGreaterThan(0.3);
  });

  it('搜索支持中文名、英文名与编号', () => {
    expect(matchesItem('绷带', 95, 'Bandage')).toBe(true);
    expect(matchesItem('bandage', 95, 'Bandage')).toBe(true);
    expect(matchesItem('95', 95, 'Bandage')).toBe(true);
    expect(matchesItem('枫木', 30, 'Maple Barricade')).toBe(true);
  });
});
