import { useMemo, useState } from "react";
import { ethers } from "ethers";
import ABI from "./abi/VERTRegistry.abi.json";

// ✅ Limpia espacios/saltos invisibles en ENV
const RPC_URL = (import.meta.env.VITE_SEPOLIA_RPC_URL || "").trim();
const CONTRACT_ADDRESS = (import.meta.env.VITE_VERT_REGISTRY_ADDRESS || "").trim();

// ✅ JSON seguro para BigInt
function safeStringify(obj) {
  return JSON.stringify(
    obj,
    (_k, v) => (typeof v === "bigint" ? v.toString() : v),
    2
  );
}

export default function App() {
  const [vertId, setVertId] = useState("");
  const [loading, setLoading] = useState(false);
  const [out, setOut] = useState(null);
  const [error, setError] = useState("");

  const provider = useMemo(() => {
    if (!RPC_URL) return null;
    // ✅ Cambio único solicitado
    return new ethers.JsonRpcProvider(String(RPC_URL));
  }, []);

  const contract = useMemo(() => {
    if (!provider || !CONTRACT_ADDRESS) return null;
    return new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
  }, [provider]);

  async function verify() {
    try {
      setError("");
      setOut(null);

      // ✅ Sanitización PRO del input (quita invisibles y espacios)
      const idRaw = vertId
        .trim()
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/\s+/g, "");

      if (!idRaw) return setError("Ingresa un VERT ID / hash.");
      if (!RPC_URL) return setError("Falta VITE_SEPOLIA_RPC_URL en .env");
      if (!CONTRACT_ADDRESS) return setError("Falta VITE_VERT_REGISTRY_ADDRESS en .env");

      // ✅ Validación address (evita ENS / saltos invisibles en Vercel)
      if (!ethers.isAddress(CONTRACT_ADDRESS)) {
        return setError(
          "VITE_VERT_REGISTRY_ADDRESS inválida (revisa espacios/saltos de línea en Vercel)."
        );
      }

      if (!contract) return setError("Contrato/provider no inicializado.");

      // ✅ Validación estricta: bytes32 debe ser 0x + 64 hex
      const BYTES32_REGEX = /^0x[0-9a-fA-F]{64}$/;
      if (!BYTES32_REGEX.test(idRaw)) {
        return setError("VERT ID inválido. Debe ser bytes32 en formato 0x + 64 hex.");
      }

      setLoading(true);

      // 1) Existe?
      if (typeof contract.exists === "function") {
        const ok = await contract.exists(idRaw);
        if (!ok) {
          setError("Este VERT ID no existe en el contrato (Sepolia).");
          return;
        }
      }

      // 2) getVERT
      if (typeof contract.getVERT === "function") {
        const data = await contract.getVERT(idRaw);

        const parsed = {
          vertId: String(data?.[0] ?? ""),
          owner: String(data?.[1] ?? ""),
          contentHash: String(data?.[2] ?? ""),
          createdAt: data?.[3] != null ? data[3].toString() : "",
          updatedAt: data?.[4] != null ? data[4].toString() : "",
          version: data?.[5] != null ? data[5].toString() : "",
          active: Boolean(data?.[6]),
        };

        setOut({ method: "getVERT", parsed, raw: data });
        return;
      }

      setError("No encontré getVERT en el contrato (ABI).");
    } catch (e) {
      setError(e?.shortMessage || e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 920, margin: "40px auto", padding: 16, fontFamily: "system-ui" }}>
      <h1 style={{ marginBottom: 6 }}>PANOR • VERT Proof (Sepolia)</h1>

      <div style={{ opacity: 0.75, marginBottom: 18 }}>
        Contrato:{" "}
        {CONTRACT_ADDRESS
          ? `${CONTRACT_ADDRESS.slice(0, 10)}...${CONTRACT_ADDRESS.slice(-8)}`
          : "—"}
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        <input
          value={vertId}
          onChange={(e) => setVertId(e.target.value)}
          placeholder="Pega aquí tu VERT ID / hash (bytes32: 0x...)"
          style={{ flex: 1, padding: 12, borderRadius: 10, border: "1px solid #ddd" }}
        />
        <button
          onClick={verify}
          disabled={loading}
          style={{
            padding: "12px 16px",
            borderRadius: 10,
            border: "1px solid #ddd",
            cursor: "pointer",
            minWidth: 140,
          }}
        >
          {loading ? "Verificando..." : "Verificar"}
        </button>
      </div>

      {error && (
        <div
          style={{
            marginTop: 14,
            padding: 12,
            borderRadius: 10,
            background: "#ffecec",
            border: "1px solid #ffb3b3",
          }}
        >
          {error}
        </div>
      )}

      {out && (
        <div style={{ marginTop: 14 }}>
          <div style={{ marginBottom: 8, opacity: 0.8 }}>
            Método usado: <b>{out.method}</b>
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 10,
              background: "#f6f6f6",
              border: "1px solid #e5e5e5",
              marginBottom: 12,
            }}
          >
            <div><b>owner:</b> {out.parsed.owner}</div>
            <div><b>contentHash:</b> {out.parsed.contentHash}</div>
            <div><b>version:</b> {out.parsed.version}</div>
            <div><b>active:</b> {String(out.parsed.active)}</div>
            <div><b>createdAt:</b> {out.parsed.createdAt}</div>
            <div><b>updatedAt:</b> {out.parsed.updatedAt}</div>
            <div><b>vertId:</b> {out.parsed.vertId}</div>
          </div>

          <pre
            style={{
              padding: 12,
              borderRadius: 10,
              background: "#fff",
              border: "1px solid #e5e5e5",
              overflow: "auto",
            }}
          >
            {safeStringify({ parsed: out.parsed, raw: out.raw })}
          </pre>
        </div>
      )}
    </div>
  );
}
