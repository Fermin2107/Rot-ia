// Modo demo SOLO para desarrollo (?demo): datos SINTÉTICOS para revisar la UI sin
// tocar Supabase. El clima sí es real (Open-Meteo) para la ubicación ficticia.
import { useEffect, useMemo, useState } from "react";
import CentroOperaciones from "../components/CentroOperaciones";
import { construirPlanCampo, hoyIso } from "../motor/adaptador";
import { getClimaDiarioMotor } from "../utils/climaService";
import { sumarDias } from "../motor/fechas";

const CAMPO = { id: "demo", name: "Campo demo (sintético)", lat: -37.32, lng: -59.13 };

function cuadrado(lat, lng, lado = 0.004) {
  return [[lat, lng], [lat + lado, lng], [lat + lado, lng + lado], [lat, lng + lado]];
}

function datosIniciales(hoy) {
  const potreros = [
    ["p1", "Lote 1", "festuca"], ["p2", "Lote 2", "festuca"], ["p3", "Lote 3", "raigras"],
    ["p4", "Lote 4", "alfalfa"], ["p5", "Bajo", "campo_natural"], ["p6", "Lote 6", "pastura_mixta"],
  ].map(([id, name, tipoPasto], i) => ({
    id, name, tipoPasto, positions: cuadrado(-37.32 + (i % 3) * 0.0045, -59.13 + Math.floor(i / 3) * 0.0045),
  }));
  const f = (d) => `${sumarDias(hoy, d)}T10:00:00.000Z`;
  const movimientos = [
    { id: "m1", potrero_id: "p2", fecha: f(-50), datos: { direccion: "entrada", cantidad: 80, categoria: "vaca_cria" } },
    { id: "m2", potrero_id: "p2", fecha: f(-44), datos: { direccion: "salida", cantidad: 80, categoria: "vaca_cria", destino: { tipo: "lote", potreroId: "p1" }, transferenciaId: "t1" } },
    { id: "m3", potrero_id: "p1", fecha: f(-44), datos: { direccion: "entrada", cantidad: 80, categoria: "vaca_cria", transferenciaId: "t1" } },
    { id: "m4", potrero_id: "p1", fecha: f(-38), datos: { direccion: "salida", cantidad: 80, categoria: "vaca_cria", destino: { tipo: "lote", potreroId: "p6" }, transferenciaId: "t2" } },
    { id: "m5", potrero_id: "p6", fecha: f(-38), datos: { direccion: "entrada", cantidad: 80, categoria: "vaca_cria", transferenciaId: "t2" } },
    { id: "m6", potrero_id: "p3", fecha: f(-6), datos: { direccion: "entrada", cantidad: 45, categoria: "vaquillona" } },
  ];
  const ndviById = {
    p1: { status: "ok", meanNdvi: 0.74, intervalTo: sumarDias(hoy, -4), history: [] },
    p2: { status: "ok", meanNdvi: 0.77, intervalTo: sumarDias(hoy, -4), history: [] },
    p3: { status: "ok", meanNdvi: 0.66, intervalTo: sumarDias(hoy, -9), history: [] },
    p4: { status: "ok", meanNdvi: 0.7, intervalTo: sumarDias(hoy, -4), history: [] },
    p5: { status: "ok", meanNdvi: 0.58, intervalTo: sumarDias(hoy, -24), history: [] },
    p6: { status: "error" },
  };
  return { potreros, movimientos, ndviById };
}

export default function DemoHoy() {
  const hoy = hoyIso();
  const [{ potreros, movimientos, ndviById }, setDatos] = useState(() => datosIniciales(hoy));
  const [mediciones, setMediciones] = useState([]);
  const [clima, setClima] = useState(null);

  useEffect(() => {
    getClimaDiarioMotor(CAMPO.lat, CAMPO.lng).then(setClima);
  }, []);

  const resultado = useMemo(
    () => construirPlanCampo({ hoy, campo: CAMPO, potreros, ndviById, movimientos, mediciones, clima }),
    [hoy, potreros, ndviById, movimientos, mediciones, clima],
  );

  async function guardar(tipo, fields, potreroId) {
    const fecha = new Date().toISOString();
    if (tipo === "medicion") {
      setMediciones((m) => [...m, { potrero_id: potreroId, fecha, metodo: fields.metodo, kg_ms_ha: fields.kgMsHa ?? null, altura_cm: fields.alturaCm ?? null }]);
      return { ok: true };
    }
    if (tipo === "movimiento") {
      const nuevos = [{ id: `n${Date.now()}`, potrero_id: potreroId, fecha, datos: { ...fields } }];
      if (fields.direccion === "salida" && fields.destino?.tipo === "lote") {
        const t = `t${Date.now()}`;
        nuevos[0].datos.transferenciaId = t;
        nuevos.push({ id: `n${Date.now()}b`, potrero_id: fields.destino.potreroId, fecha, datos: { direccion: "entrada", cantidad: fields.cantidad, categoria: fields.categoria, transferenciaId: t } });
      }
      setDatos((d) => ({ ...d, movimientos: [...d.movimientos, ...nuevos] }));
    }
    return { ok: true };
  }

  return (
    <div style={{ minHeight: "100vh", background: "#dfe9dc" }}>
      <p style={{ margin: 0, padding: 8, textAlign: "center", fontWeight: 800, background: "#fff1e8", color: "#b4441b" }}>
        MODO DEMO · datos sintéticos · no se guarda nada
      </p>
      <CentroOperaciones
        open
        onClose={() => {}}
        campo={CAMPO}
        potreros={potreros}
        resultado={resultado}
        clima={clima}
        onGuardarEvento={guardar}
      />
    </div>
  );
}
