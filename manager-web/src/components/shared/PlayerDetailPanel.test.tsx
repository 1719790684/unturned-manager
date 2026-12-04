import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { PlayerDetailPanel } from "./PlayerDetailPanel.js";
import type { PlayerDetail, MapInfo } from "@unturned-manager/shared";

function makeDetail(overrides: Partial<PlayerDetail> = {}): PlayerDetail {
  return {
    steamId: "76561198296194775",
    name: "测试玩家",
    character: "ACE",
    position: { x: 100, y: 60, z: -50, yaw: 90, map: "PEI" },
    vitals: { health: 80, hunger: 60, thirst: 40, infection: 20, broken: false },
    inventory: [],
    territory: { structureCount: 3, barricadeCount: 5 },
    playtimeSeconds: 600,
    ...overrides,
  };
}

const mapInfo: MapInfo = { name: "PEI", size: 4096, border: 128 };

function openPanel(ui: React.ReactElement) {
  render(ui);
  fireEvent.click(screen.getByRole("button", { name: /游戏内详情/ }));
}

describe("PlayerDetailPanel 地图与手持物品", () => {
  it("展开后显示地图名与坐标，坐标按地图尺寸归一化", () => {
    const detail = makeDetail();
    openPanel(<PlayerDetailPanel detail={detail} mapInfo={mapInfo} />);

    expect(screen.getByText("PEI")).toBeTruthy();
    expect(screen.getByText("X 100.0")).toBeTruthy();
    expect(screen.getByText("Z -50.0")).toBeTruthy();
    // 视角朝向 90° = 东
    expect(screen.getByText(/东/)).toBeTruthy();
  });

  it("没有 mapInfo 时用玩家快照里的地图名兜底", () => {
    openPanel(<PlayerDetailPanel detail={makeDetail()} />);
    expect(screen.getByText("PEI")).toBeTruthy();
  });

  it("显示手持枪械的开火模式、弹药与配件", () => {
    const detail = makeDetail({
      heldItem: {
        itemId: 4,
        name: "Eaglefire",
        isGun: true,
        gun: {
          firemode: "AUTO",
          ammoMagazine: 25,
          ammoTotal: 75,
          ammoMin: 30,
          ammoMax: 30,
          firerate: 8.5,
          isReloading: false,
          attachments: {
            sight: 5,
            sightName: "Iron Sights",
            tactical: 0,
            grip: 0,
            barrel: 0,
            magazine: 0,
          },
        },
      },
    });
    openPanel(<PlayerDetailPanel detail={detail} mapInfo={mapInfo} />);

    expect(screen.getByText("当前手持")).toBeTruthy();
    expect(screen.getByText("Eaglefire")).toBeTruthy();
    expect(screen.getByText("全自动")).toBeTruthy();
    expect(screen.getByText("25")).toBeTruthy();
    expect(screen.getByText("75")).toBeTruthy();
    expect(screen.getByText("Iron Sights")).toBeTruthy();
    // 无配件的槽位显示“无”
    expect(screen.getAllByText("无").length).toBeGreaterThanOrEqual(4);
  });

  it("背包中的枪械展开配件详情", () => {
    const detail = makeDetail({
      inventory: [{
        itemId: 4,
        amount: 1,
        slot: "页0",
        quality: 85,
        gun: {
          attachments: {
            sight: 5,
            sightName: "Iron Sights",
            tactical: 0,
            grip: 0,
            barrel: 0,
            magazine: 0,
          },
        },
      }],
    });
    openPanel(<PlayerDetailPanel detail={detail} mapInfo={mapInfo} />);

    expect(screen.getByText(/1 把枪械可展开配件/)).toBeTruthy();
    expect(screen.getByText("Iron Sights")).toBeTruthy();
  });

  it("手持非枪械物品时只显示物品信息", () => {
    const detail = makeDetail({
      heldItem: { itemId: 95, name: "绷带", isGun: false },
    });
    openPanel(<PlayerDetailPanel detail={detail} mapInfo={mapInfo} />);

    expect(screen.getByText("绷带")).toBeTruthy();
    expect(screen.getByText(/编号 95 · 物品/)).toBeTruthy();
    expect(screen.queryByText("开火模式")).toBeNull();
  });

  it("背包格子显示穿戴部位与物品名称，切到空页不消失", () => {
    const detail = makeDetail({
      inventoryPages: [
        { page: 0, width: 3, height: 2, items: [
          { index: 0, x: 0, y: 0, sizeX: 1, sizeY: 1, itemId: 95, amount: 3 },
        ] },
        { page: 1, width: 0, height: 0, items: [] },  // 未穿戴的背心
      ],
    });
    openPanel(<PlayerDetailPanel detail={detail} mapInfo={mapInfo} />);

    // 部位标签与物品名称（图例）
    expect(screen.getByText("主背包")).toBeTruthy();
    expect(screen.getByText("背心")).toBeTruthy();
    expect(screen.getAllByText(/绷带/).length).toBeGreaterThan(0);

    // 切到空页——模块应保留并显示提示，不是整个消失
    fireEvent.click(screen.getByText("背心"));
    expect(screen.getByText(/背心未穿戴/)).toBeTruthy();
    expect(screen.getByText("主背包")).toBeTruthy();
  });


  it("点击格子物品可选删除或回收，二次确认后回调", () => {
    const onRecycle = vi.fn();
    const detail = makeDetail({
      inventoryPages: [
        { page: 2, width: 2, height: 1, items: [
          { index: 3, x: 0, y: 0, sizeX: 1, sizeY: 1, itemId: 95, amount: 2 },
        ] },
      ],
    });
    openPanel(<PlayerDetailPanel detail={detail} mapInfo={mapInfo} onRecycle={onRecycle} />);

    // 点击格子占用按钮（title 含"点击操作"）
    const cell = screen.getByTitle(/绷带.*点击操作/);
    fireEvent.click(cell);

    // 出现删除与回收两个按钮
    expect(screen.getByRole('button', { name: '删除' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '回收' })).toBeTruthy();

    // 点回收 → 二次确认 → 确认移除
    fireEvent.click(screen.getByRole('button', { name: '回收' }));
    expect(screen.getByText(/确定移除/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '确认移除' }));

    expect(onRecycle).toHaveBeenCalledWith(2, 3, 95);
  });

});
