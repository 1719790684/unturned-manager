import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Save, X, Plus } from "lucide-react";
import { Dialog } from "../shared/Dialog.js";
import { Button } from "../ui/button.js";
import { Input } from "../ui/input.js";
import type { CreateServerPayload } from "@/hooks/useServer";
import { apiClient } from "@/api/client";

interface CreateServerForm {
  id: string;
  name: string;
  gamePort: number;
  ownerSteamId: string;
  installDir: string;
}

/**
 * 创建新实例弹窗——取消/创建。
 * 走 react-hook-form(项目铁律)。提交经 onCreated 回调接真实 POST /servers。
 *
 * RCON 凭证字段不存在——所有命令通过 PTY 终端 owner-trust 模型执行。
 *
 * @param props - 组件属性
 * @param props.open - 弹窗是否打开
 * @param props.onClose - 关闭回调
 * @param props.onCreated - 提交回调,接收创建负载并异步创建;失败抛错由本组件 toast
 * @returns 创建实例弹窗 React 元素
 *
 * @example
 * ```tsx
 * <CreateServerDialog open={open} onClose={close} onCreated={addServer} />
 * ```
 */
export function CreateServerDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (server: CreateServerPayload) => Promise<void>;
}) {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateServerForm>({
    defaultValues: {
      id: "",
      name: "",
      gamePort: 27015,
      ownerSteamId: "76561198000000000",
      installDir: "/opt/unturned",
    },
  });

  const [suggested, setSuggested] = useState<number | null>(null);

  // 打开弹窗时拉取一个不与现有实例冲突的端口作为默认值
  useEffect(() => {
    if (!open) return;
    void apiClient
      .get<{ data: { port: number } }>("/servers/suggest-port")
      .then((res) => {
        const port = res.data.data?.port;
        if (typeof port === "number") {
          setSuggested(port);
          setValue("gamePort", port);
        }
      })
      .catch(() => undefined);
  }, [open, setValue]);

  const onSubmit = async (data: CreateServerForm) => {
    if (!onCreated) {
      toast.error("创建通道未就绪");
      return;
    }
    try {
      await onCreated({
        id: data.id,
        name: data.name || data.id,
        gamePort: Number(data.gamePort),
        ownerSteamId: data.ownerSteamId,
        installDir: data.installDir,
      });
      toast.success(`实例「${data.id}」已创建`);
      reset();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建实例失败");
    }
  };

  return (
    <Dialog open={open} onClose={onClose} width={520}>
      <form onSubmit={handleSubmit(onSubmit)} className="p-4 space-y-3">
        <Dialog.Title>创建新实例</Dialog.Title>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm text-slate-400 mb-1">
              实例标识
            </label>
            <Input
              {...register("id", { required: "请输入实例标识" })}
              placeholder="MyServer"
              className="h-9 text-sm"
            />
            {errors.id && (
              <p
                role="alert"
                className="text-sm mt-1"
                style={{ color: "#EF4444" }}
              >
                {errors.id.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">名称</label>
            <Input
              {...register("name")}
              placeholder="我的 Unturned 服务器"
              className="h-9 text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm text-slate-400">游戏端口</label>
              {suggested !== null && (
                <button
                  type="button"
                  onClick={() => setValue("gamePort", suggested)}
                  className="text-xs text-emerald-400 hover:underline"
                >
                  用推荐端口 {suggested}
                </button>
              )}
            </div>
            <Input
              type="number"
              {...register("gamePort", {
                valueAsNumber: true,
                required: "请输入端口",
              })}
              className="h-9 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1">
              每个实例会占用端口本身和下一个端口，不能与其他实例重复
            </p>
            {errors.gamePort && (
              <p
                role="alert"
                className="text-sm mt-1"
                style={{ color: "#EF4444" }}
              >
                {errors.gamePort.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">
              服主 Steam ID
            </label>
            <Input
              {...register("ownerSteamId", {
                required: "请输入服主 Steam ID",
              })}
              placeholder="76561198000000000"
              className="h-9 text-sm font-mono"
            />
            {errors.ownerSteamId && (
              <p
                role="alert"
                className="text-sm mt-1"
                style={{ color: "#EF4444" }}
              >
                {errors.ownerSteamId.message}
              </p>
            )}
          </div>
          <div className="col-span-2">
            <label className="block text-sm text-slate-400 mb-1">
              安装目录
            </label>
            <Input
              {...register("installDir", { required: "请输入安装目录" })}
              placeholder="/opt/unturned"
              className="h-9 text-sm font-mono"
            />
            {errors.installDir && (
              <p
                role="alert"
                className="text-sm mt-1"
                style={{ color: "#EF4444" }}
              >
                {errors.installDir.message}
              </p>
            )}
          </div>
          {/* 创建实例不需要 RCON 凭证字段 */}
        </div>

        <Dialog.Footer>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting}
          >
            <X size={14} /> 取消
          </Button>
          <Button type="submit" size="sm" disabled={isSubmitting}>
            {isSubmitting ? (
              <Save size={14} className="animate-pulse" />
            ) : (
              <Plus size={14} />
            )}
            {isSubmitting ? "创建中..." : "创建"}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  );
}
