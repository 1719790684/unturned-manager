import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { GiveItemDialog } from './GiveItemDialog.js';

describe('GiveItemDialog 双模式与中文名', () => {
  const base = {
    open: true,
    playerName: '测试玩家',
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
  };

  it('默认图标模式，显示中文物资名', () => {
    render(<GiveItemDialog {...base} />);
    // 英文原名 Bandage 应显示为「绷带」
    expect(screen.getByText('绷带')).toBeTruthy();
    expect(screen.getByLabelText('列表模式')).toBeTruthy();
  });

  it('切换到列表模式，显示中文名与英文副标题', () => {
    render(<GiveItemDialog {...base} />);
    fireEvent.click(screen.getByLabelText('列表模式'));
    fireEvent.change(screen.getByPlaceholderText('搜索中文名 / 英文名 / 编号'), {
      target: { value: 'Bandage' },
    });
    // 列表模式下应能按英文搜到，并显示中文
    expect(screen.getByText('绷带')).toBeTruthy();
  });

  it('中文搜索能命中英文原名的物品', () => {
    render(<GiveItemDialog {...base} />);
    fireEvent.change(screen.getByPlaceholderText('搜索中文名 / 英文名 / 编号'), {
      target: { value: '绷带' },
    });
    expect(screen.getAllByText(/绷带/).length).toBeGreaterThan(0);
  });

  it('选中物品后确认发放回调携带正确编号', () => {
    const onConfirm = vi.fn();
    render(<GiveItemDialog {...base} onConfirm={onConfirm} />);
    fireEvent.change(screen.getByPlaceholderText('搜索中文名 / 英文名 / 编号'), {
      target: { value: '95' },
    });
    const buttons = screen.getAllByRole('button').filter((b) => b.textContent?.includes('95'));
    expect(buttons.length).toBeGreaterThan(0);
    fireEvent.click(buttons[0]!);
    const confirm = screen.getByText('确认发放');
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalled();
    expect(onConfirm.mock.calls[0]![0]).toBe(95);
  });
});
