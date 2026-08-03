// ====== Configuración ALQUIPC ======
const VALOR_DIA = 35000;          // Valor del alquiler por equipo por día
const MIN_EQUIPOS = 2;            // Mínimo de equipos
const DESC_ADICIONAL = 0.02;      // 2% por día adicional
const MAX_DESC_ADICIONAL = 0.15;  // Tope (15%) para evitar quiebre de la empresa
const INCREMENTO_DOMICILIO = 0.05; // +5% fuera de la ciudad
const DESC_ESTABLECIMIENTO = 0.05; // -5% dentro del establecimiento

const OPCIONES = {
    1: 'Dentro de la ciudad',
    2: 'Fuera de la ciudad',
    3: 'Dentro del establecimiento'
};

// ====== Persistencia con localStorage ======
const LSK_FACTURAS = 'alquipc_facturas';
const LSK_CONTADOR = 'alquipc_contador';
const LSK_SESION = 'alquipc_sesion';

const formatearPesos = (n) =>
    '$' + n.toLocaleString('es-CO', { maximumFractionDigits: 0 });

function cargarFacturas() {
    try {
        return JSON.parse(localStorage.getItem(LSK_FACTURAS)) || [];
    } catch { return []; }
}
function guardarFacturas(lista) {
    localStorage.setItem(LSK_FACTURAS, JSON.stringify(lista));
}
function generarId() {
    const n = (parseInt(localStorage.getItem(LSK_CONTADOR) || '0', 10)) + 1;
    localStorage.setItem(LSK_CONTADOR, String(n));
    return 'CLI-' + String(n).padStart(4, '0');
}
function sesionId() {
    return localStorage.getItem(LSK_SESION);
}
function setSesion(id) {
    if (id) localStorage.setItem(LSK_SESION, id);
    else localStorage.removeItem(LSK_SESION);
}
function facturaPorId(id) {
    return cargarFacturas().find(f => f.id === id) || null;
}

// ====== Cálculo de totales ======
function calcularTotales(f) {
    const diasIniciales = Math.max(1, parseInt(f.diasIniciales) || 0);
    const diasAdicionales = Math.max(0, parseInt(f.diasAdicionales) || 0);
    const equipos = Math.max(MIN_EQUIPOS, parseInt(f.equipos) || 0);
    const opcion = parseInt(f.opcion) || 1;

    // Subtotal días iniciales (sin descuentos)
    const subtotalInicial = equipos * diasIniciales * VALOR_DIA;

    // Costo de días adicionales con descuento acumulado y tope
    const costoAdicBruto = equipos * diasAdicionales * VALOR_DIA;
    const porcentajeDescAdic = diasAdicionales > 0
        ? Math.min(diasAdicionales * DESC_ADICIONAL, MAX_DESC_ADICIONAL)
        : 0;
    const montoDescAdic = costoAdicBruto * porcentajeDescAdic;
    const costoAdicional = costoAdicBruto - montoDescAdic;

    // Base antes del modificador de opción
    const base = subtotalInicial + costoAdicional;

    // Modificador de opción (aplica al total)
    let modificador = 0;
    let labelMod = '';
    if (opcion === 2) {
        modificador = INCREMENTO_DOMICILIO;   // +5%
        labelMod = 'Incremento domicilio (+5%)';
    } else if (opcion === 3) {
        modificador = -DESC_ESTABLECIMIENTO;  // -5%
        labelMod = 'Descuento establecimiento (-5%)';
    } else {
        labelMod = 'Sin recargo';
    }
    const montoMod = base * modificador;
    const total = base + montoMod;

    // Resumen
    const descuentos = montoDescAdic + (montoMod < 0 ? -montoMod : 0);
    const incrementos = montoMod > 0 ? montoMod : 0;

    return {
        equipos, diasIniciales, diasAdicionales, opcion,
        subtotalInicial, costoAdicBruto, montoDescAdic,
        porcentajeDescAdic, costoAdicional, base,
        modificador, montoMod, labelMod, total,
        descuentos, incrementos
    };
}

// ====== Toast ======
let toastBs = null;
function mostrarToast(msg, tipo = 'primary') {
    const el = document.getElementById('toast');
    document.getElementById('toastBody').textContent = msg;
    el.className = 'toast align-items-center text-white bg-' + tipo + ' border-0';
    if (!toastBs) toastBs = bootstrap.Toast.getOrCreateInstance(el, { delay: 2500 });
    toastBs.show();
}

// ====== Interacción con el DOM ======
const formAlquiler = document.getElementById('formAlquiler');
const formAdicionales = document.getElementById('formAdicionales');
const sesionVacia = document.getElementById('sesionVacia');
const sesionActiva = document.getElementById('sesionActiva');
const reciboVacio = document.getElementById('reciboVacio');
const recibo = document.getElementById('recibo');
const btnEnviar = document.getElementById('btnEnviar');
const btnCerrar = document.getElementById('btnCerrar');

// 1. Crear alquiler
formAlquiler.addEventListener('submit', (e) => {
    e.preventDefault();
    const cliente = document.getElementById('cliente').value.trim();
    const email = document.getElementById('email').value.trim();
    const equipos = parseInt(document.getElementById('equipos').value, 10);
    const diasIniciales = parseInt(document.getElementById('diasIniciales').value, 10);
    const opcion = parseInt(document.getElementById('opcion').value, 10);

    if (!cliente) return mostrarToast('Ingrese el nombre del cliente.', 'danger');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return mostrarToast('Correo no válido.', 'danger');
    if (!Number.isInteger(equipos) || equipos < MIN_EQUIPOS) return mostrarToast(`Mínimo ${MIN_EQUIPOS} equipos.`, 'danger');
    if (!Number.isInteger(diasIniciales) || diasIniciales < 1) return mostrarToast('Días iniciales mínimo 1.', 'danger');
    if (![1, 2, 3].includes(opcion)) return mostrarToast('Opción de alquiler inválida.', 'danger');

    const id = generarId();
    const factura = {
        id, cliente, email, equipos, diasIniciales,
        diasAdicionales: 0, opcion,
        creadoEn: new Date().toISOString(),
        estado: 'Activo'
    };
    const lista = cargarFacturas();
    lista.push(factura);
    guardarFacturas(lista);
    setSesion(id);

    mostrarToast(`Alquiler creado. ID asignado: ${id}`, 'success');
    formAlquiler.reset();
    document.getElementById('equipos').value = MIN_EQUIPOS;
    document.getElementById('diasIniciales').value = 1;

    renderTodo();
});

// 2. Agregar días adicionales
formAdicionales.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = sesionId();
    if (!id) return mostrarToast('No hay alquiler activo.', 'danger');
    const diasAdic = parseInt(document.getElementById('diasAdicionalesInput').value, 10);
    if (!Number.isInteger(diasAdic) || diasAdic < 1) {
        return mostrarToast('Ingrese al menos 1 día adicional.', 'danger');
    }
    const lista = cargarFacturas();
    const idx = lista.findIndex(f => f.id === id);
    if (idx === -1) return mostrarToast('Alquiler no encontrado.', 'danger');

    lista[idx].diasAdicionales = (parseInt(lista[idx].diasAdicionales) || 0) + diasAdic;
    guardarFacturas(lista);
    mostrarToast(`Se agregaron ${diasAdic} día(s) adicional(es).`, 'success');
    document.getElementById('diasAdicionalesInput').value = 1;
    renderTodo();
});

// 3. Enviar por correo (mailto con datos del recibo)
btnEnviar.addEventListener('click', () => {
    const f = facturaPorId(sesionId());
    if (!f) return;
    const t = calcularTotales(f);
    const asunto = `Recibo de alquiler ALQUIPC - ${f.id}`;
    const cuerpo =
        `ALQUIPC - Recibo de alquiler\n` +
        `----------------------------------\n` +
        `ID Cliente: ${f.id}\n` +
        `Cliente: ${f.cliente}\n` +
        `Opción de alquiler: ${OPCIONES[f.opcion]}\n` +
        `Equipos alquilados: ${t.equipos}\n` +
        `Días iniciales: ${t.diasIniciales}\n` +
        `Días adicionales: ${t.diasAdicionales}\n` +
        `Descuento días adicionales: ${formatearPesos(t.montoDescAdic)} (${(t.porcentajeDescAdic * 100).toFixed(0)}%)\n` +
        (t.opcion === 2 ? `Incremento domicilio (+5%): ${formatearPesos(t.incrementos)}\n` : '') +
        (t.opcion === 3 ? `Descuento establecimiento (-5%): ${formatearPesos(t.descuentos - t.montoDescAdic)}\n` : '') +
        `----------------------------------\n` +
        `TOTAL A CANCELAR: ${formatearPesos(t.total)}\n` +
        `----------------------------------\n` +
        `Gracias por confiar en ALQUIPC.`;
    window.location.href = `mailto:${encodeURIComponent(f.email)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
});

// 4. Cerrar alquiler
btnCerrar.addEventListener('click', () => {
    const id = sesionId();
    if (!id) return;
    if (!confirm('¿Cerrar el alquiler activo? Se marcará como Finalizado.')) return;
    const lista = cargarFacturas();
    const idx = lista.findIndex(f => f.id === id);
    if (idx !== -1) {
        lista[idx].estado = 'Finalizado';
        guardarFacturas(lista);
    }
    setSesion(null);
    mostrarToast('Alquiler finalizado.', 'success');
    renderTodo();
});

// ====== Render ======
function renderTodo() {
    renderSesion();
    renderRecibo();
    renderTabla();
    renderBotones();
}

function renderSesion() {
    const f = facturaPorId(sesionId());
    if (!f) {
        sesionVacia.classList.remove('d-none');
        sesionActiva.classList.add('d-none');
        return;
    }
    sesionVacia.classList.add('d-none');
    sesionActiva.classList.remove('d-none');
    document.getElementById('sIdCliente').textContent = f.id;
    document.getElementById('sCliente').textContent = f.cliente;
    document.getElementById('sEquipos').textContent = f.equipos;
    document.getElementById('sDiasIniciales').textContent = f.diasIniciales;
    document.getElementById('sDiasAdicionales').textContent = f.diasAdicionales || 0;
    document.getElementById('sOpcion').textContent = OPCIONES[f.opcion];
}

function renderRecibo() {
    const f = facturaPorId(sesionId());
    if (!f) {
        reciboVacio.classList.remove('d-none');
        recibo.classList.add('d-none');
        return;
    }
    const t = calcularTotales(f);

    const descuentoEstablec = t.opcion === 3 ? (t.descuentos - t.montoDescAdic) : 0;
    const incrementoDomicilio = t.opcion === 2 ? t.incrementos : 0;

    reciboVacio.classList.add('d-none');
    recibo.classList.remove('d-none');
    recibo.innerHTML = `
        <div class="recibo">
            <h2 class="h5 mb-3">ALQUIPC — Recibo de alquiler</h2>
            <div class="linea"><span>ID Cliente</span><strong>${f.id}</strong></div>
            <div class="linea"><span>Cliente</span><strong>${f.cliente}</strong></div>
            <div class="linea"><span>Correo electrónico</span><strong>${f.email}</strong></div>
            <div class="linea"><span>Opción de alquiler</span><strong>${OPCIONES[t.opcion]}</strong></div>
            <div class="linea"><span>Equipos alquilados</span><strong>${t.equipos}</strong></div>
            <div class="linea"><span>Días iniciales</span><strong>${t.diasIniciales}</strong></div>
            <div class="linea"><span>Días adicionales</span><strong>${t.diasAdicionales}</strong></div>
            <div class="linea"><span>Subtotal días iniciales</span><strong>${formatearPesos(t.subtotalInicial)}</strong></div>
            ${t.diasAdicionales > 0 ? `
                <div class="linea"><span>Costo días adicionales (bruto)</span><strong>${formatearPesos(t.costoAdicBruto)}</strong></div>
                <div class="linea"><span>Descuento días adicionales (${(t.porcentajeDescAdic * 100).toFixed(0)}%)</span>
                    <strong class="tag tag-verde">- ${formatearPesos(t.montoDescAdic)}</strong></div>
            ` : ''}
            ${incrementoDomicilio > 0 ? `
                <div class="linea"><span>Incremento domicilio (+5%)</span>
                    <strong class="tag tag-rojo">+ ${formatearPesos(incrementoDomicilio)}</strong></div>
            ` : ''}
            ${descuentoEstablec > 0 ? `
                <div class="linea"><span>Descuento establecimiento (-5%)</span>
                    <strong class="tag tag-verde">- ${formatearPesos(descuentoEstablec)}</strong></div>
            ` : ''}
            ${t.opcion === 1 ? `<div class="linea"><span>Recargo</span><span class="tag tag-gris">Ninguno</span></div>` : ''}
            <div class="linea total"><span>TOTAL A CANCELAR</span><span>${formatearPesos(t.total)}</span></div>
            <div class="text-muted small mt-3">
                 Recibo sin impresión — disponible para envío por e-mail a <strong>${f.email}</strong>.
            </div>
        </div>`;
}

function renderTabla() {
    const tbody = document.getElementById('tablaFacturas');
    const lista = cargarFacturas().slice().reverse();
    if (lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted py-3">Sin facturas registradas.</td></tr>`;
        return;
    }
    tbody.innerHTML = lista.map(f => {
        const t = calcularTotales(f);
        const descuentoEstablec = t.opcion === 3 ? (t.descuentos - t.montoDescAdic) : 0;
        const incrementoDomicilio = t.opcion === 2 ? t.incrementos : 0;
        return `
            <tr>
                <td>${f.id}</td>
                <td>${f.cliente}<br><span class="text-muted small">${f.email}</span></td>
                <td>${OPCIONES[t.opcion]}</td>
                <td>${t.equipos}</td>
                <td>${t.diasIniciales}</td>
                <td>${t.diasAdicionales}</td>
                <td>${formatearPesos(t.montoDescAdic + descuentoEstablec)}</td>
                <td>${formatearPesos(incrementoDomicilio)}</td>
                <td><strong>${formatearPesos(t.total)}</strong></td>
                <td>
                    <span class="badge ${f.estado === 'Activo' ? 'bg-success' : 'bg-secondary'}">${f.estado}</span>
                    ${f.estado === 'Activo' ? `<button class="btn btn-link btn-sm p-0 ms-2 activar-btn" data-id="${f.id}">activar</button>` : ''}
                </td>
            </tr>`;
    }).join('');

    tbody.querySelectorAll('.activar-btn').forEach(b => {
        b.addEventListener('click', () => {
            setSesion(b.dataset.id);
            mostrarToast('Sesión cambiada.', 'success');
            renderTodo();
        });
    });
}

function renderBotones() {
    const hay = !!facturaPorId(sesionId());
    btnEnviar.disabled = !hay;
    btnCerrar.disabled = !hay;
}

// ====== Inicialización ======
renderTodo();