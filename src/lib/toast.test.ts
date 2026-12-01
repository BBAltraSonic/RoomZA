import { describe, expect, it, vi } from "vitest";

describe("first-load toast", () => {
  it("should hold toasts raised before the Toaster mounts and show them once it does", async () => {
    vi.resetModules();
    const { toast, toasterMounted } = await import("./toast");
    const show = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), message: vi.fn() });

    toast("Saved search match", { description: "A new home" });
    toast.error("Saved homes could not be loaded.");
    await Promise.resolve();
    expect(show).not.toHaveBeenCalled();

    toasterMounted({ toast: show } as unknown as typeof import("sonner"));
    await vi.waitFor(() => expect(show).toHaveBeenCalledWith("Saved search match", { description: "A new home" }));
    expect(show.error).toHaveBeenCalledWith("Saved homes could not be loaded.");

    toast.success("Home saved");
    await vi.waitFor(() => expect(show.success).toHaveBeenCalledWith("Home saved"));
  });
});
