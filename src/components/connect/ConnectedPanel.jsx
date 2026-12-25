import { Loader2, Power, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ConnectedPanel({ session, busy, onReconnect, onDisconnect }) {
  return (
    <div className="space-y-5 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-success/15 text-success">
        <ShieldCheck className="h-7 w-7" />
      </div>
      <div>
        <h2 className="font-heading text-xl font-semibold">WhatsApp is connected</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {session.phone_number ? `+${session.phone_number}` : "Linked device"} · {session.device_name || "WhatsApp"}
        </p>
        {session.last_connected_at && (
          <p className="mt-1 text-xs text-muted-foreground">
            Linked {new Date(session.last_connected_at).toLocaleString("en-US", { timeZone: "UTC" })} UTC
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="outline" onClick={onReconnect} disabled={busy !== ""}>
          {busy === "reconnect" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Reconnect
        </Button>
        <Button variant="destructive" onClick={onDisconnect} disabled={busy !== ""}>
          {busy === "disconnect" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
          Disconnect
        </Button>
      </div>
    </div>
  );
}