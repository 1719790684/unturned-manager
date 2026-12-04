import { describe, it, expect } from "vitest";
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
});
