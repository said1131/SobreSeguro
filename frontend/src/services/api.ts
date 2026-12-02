import {
  demoUser,
  findStoredUser,
  getStoredUser,
  saveStoredUser,
  type AppUser,
} from '../data/userStorage'

interface Sobre {
  id: number
  nombre: string
  porcentaje: number
  saldo: number
  esAhorro: boolean
  activo: boolean
  esAutomatico: boolean
  montoAutomatico: number
  frecuenciaAutomatica: string
  fechaBloqueo?: string | null
  tiempoBloqueoMeses: number
}

interface Movimiento {
  id: number
  tipo: 'Ingreso' | 'Retiro'
  monto: number
  concepto: string
  fecha: string
  sobreId: number | null
  sobreNombre: string | null
}

interface DatosLocales {
  sobres: Sobre[]
  movimientos: Movimiento[]
  siguienteSobreId: number
  siguienteMovimientoId: number
  codigoRecuperacion: string | null
  expiraCodigo: number | null
  demoDataVersion?: number
}

type ErrorRetiro = Error & {
  bloqueado?: boolean
  diasRestantes?: number
  fechaDesbloqueo?: string
}

const DATA_KEY = 'sobreseguro-finanzas-v1'
const DEMO_DATA_VERSION = 1

function error(mensaje: string) {
  return new Error(mensaje)
}

function crearDatosDemostracion(): DatosLocales {
  const fechaBloqueo = sumarMeses(new Date(), 3)
  fechaBloqueo.setDate(fechaBloqueo.getDate() + 2)
  const fechaHace = (dias: number) => {
    const fecha = new Date()
    fecha.setDate(fecha.getDate() - dias)
    return fecha.toISOString()
  }

  return {
    sobres: [
      { id: 1, nombre: 'Ahorro', porcentaje: 10, saldo: 350, esAhorro: true, activo: true, esAutomatico: false, montoAutomatico: 0, frecuenciaAutomatica: 'mensual', fechaBloqueo: fechaBloqueo.toISOString(), tiempoBloqueoMeses: 3 },
      { id: 2, nombre: 'Vivienda', porcentaje: 25, saldo: 875, esAhorro: false, activo: true, esAutomatico: false, montoAutomatico: 0, frecuenciaAutomatica: 'mensual', fechaBloqueo: null, tiempoBloqueoMeses: 0 },
      { id: 3, nombre: 'Alimentación', porcentaje: 20, saldo: 700, esAhorro: false, activo: true, esAutomatico: false, montoAutomatico: 0, frecuenciaAutomatica: 'mensual', fechaBloqueo: null, tiempoBloqueoMeses: 0 },
      { id: 4, nombre: 'Transporte', porcentaje: 15, saldo: 525, esAhorro: false, activo: true, esAutomatico: false, montoAutomatico: 0, frecuenciaAutomatica: 'mensual', fechaBloqueo: null, tiempoBloqueoMeses: 0 },
      { id: 5, nombre: 'Servicios', porcentaje: 15, saldo: 525, esAhorro: false, activo: true, esAutomatico: false, montoAutomatico: 0, frecuenciaAutomatica: 'mensual', fechaBloqueo: null, tiempoBloqueoMeses: 0 },
      { id: 6, nombre: 'Otros', porcentaje: 15, saldo: 445, esAhorro: false, activo: true, esAutomatico: false, montoAutomatico: 0, frecuenciaAutomatica: 'mensual', fechaBloqueo: null, tiempoBloqueoMeses: 0 },
    ],
    movimientos: [
      { id: 1, tipo: 'Ingreso', monto: 1500, concepto: 'Ingreso - Sueldo', fecha: fechaHace(9), sobreId: null, sobreNombre: null },
      { id: 2, tipo: 'Ingreso', monto: 1000, concepto: 'Ingreso - Transferencia', fecha: fechaHace(5), sobreId: null, sobreNombre: null },
      { id: 3, tipo: 'Ingreso', monto: 1000, concepto: 'Ingreso - Sueldo', fecha: fechaHace(2), sobreId: null, sobreNombre: null },
      { id: 4, tipo: 'Retiro', monto: 80, concepto: 'Retiro de Otros', fecha: fechaHace(1), sobreId: 6, sobreNombre: 'Otros' },
    ],
    siguienteSobreId: 7,
    siguienteMovimientoId: 5,
    codigoRecuperacion: null,
    expiraCodigo: null,
    demoDataVersion: DEMO_DATA_VERSION,
  }
}

function emailActual() {
  const user = getStoredUser()
  if (!user) {
    throw error('Inicia sesión para consultar tus datos.')
  }
  return user.email.trim().toLowerCase()
}

function leerDatos(email = emailActual()): DatosLocales {
  const key = `${DATA_KEY}:${encodeURIComponent(email)}`
  const esUsuarioDemo = email.trim().toLowerCase() === demoUser.email.toLowerCase()
  const stored = localStorage.getItem(key)
  if (stored) {
    try {
      const datos = JSON.parse(stored) as DatosLocales
      if (esUsuarioDemo && datos.demoDataVersion !== DEMO_DATA_VERSION) {
        const datosDemo = crearDatosDemostracion()
        guardarDatos(datosDemo, email)
        return datosDemo
      }
      return datos
    } catch {
      throw error('Los datos locales están dañados y no se pudieron leer.')
    }
  }

  if (esUsuarioDemo) {
    const datosDemo = crearDatosDemostracion()
    guardarDatos(datosDemo, email)
    return datosDemo
  }

  const now = new Date().toISOString()
  return {
    sobres: [{
      id: 1,
      nombre: 'Ahorro',
      porcentaje: 0,
      saldo: 0,
      esAhorro: true,
      activo: true,
      esAutomatico: false,
      montoAutomatico: 0,
      frecuenciaAutomatica: 'mensual',
      fechaBloqueo: now,
      tiempoBloqueoMeses: 0,
    }],
    movimientos: [],
    siguienteSobreId: 2,
    siguienteMovimientoId: 1,
    codigoRecuperacion: null,
    expiraCodigo: null,
  }
}

function guardarDatos(datos: DatosLocales, email = emailActual()) {
  localStorage.setItem(`${DATA_KEY}:${encodeURIComponent(email)}`, JSON.stringify(datos))
}

function redondear(monto: number) {
  return Number(monto.toFixed(2))
}

function esResiduo(sobre: Sobre) {
  return !sobre.esAhorro && sobre.nombre.trim().toLowerCase() === 'residuo'
}

function sobresActivos(datos: DatosLocales) {
  return datos.sobres.filter(sobre => sobre.activo).map(sobre => {
    if (!esResiduo(sobre)) return { ...sobre }
    const ahorro = datos.sobres.find(s => s.esAhorro && s.activo)?.porcentaje ?? 0
    const otros = datos.sobres
      .filter(s => s.activo && !s.esAhorro && !esResiduo(s))
      .reduce((total, s) => total + s.porcentaje, 0)
    return { ...sobre, porcentaje: Math.max(0, 100 - ahorro - otros) }
  })
}

function crearMovimiento(
  datos: DatosLocales,
  movimiento: Omit<Movimiento, 'id' | 'fecha'>,
) {
  datos.movimientos.push({
    ...movimiento,
    id: datos.siguienteMovimientoId++,
    fecha: new Date().toISOString(),
  })
}

function obtenerSobre(datos: DatosLocales, id: number) {
  return datos.sobres.find(sobre => sobre.id === id && sobre.activo)
}

function validarPorcentaje(sobres: Sobre[], id: number, porcentaje: number) {
  if (!Number.isFinite(porcentaje) || porcentaje < 0 || porcentaje > 100) {
    throw error('El porcentaje debe estar entre 0 y 100.')
  }
  const ahorro = sobres.find(sobre => sobre.esAhorro)?.porcentaje ?? 0
  const usados = sobres
    .filter(sobre => sobre.activo && !sobre.esAhorro && sobre.id !== id && !esResiduo(sobre))
    .reduce((total, sobre) => total + sobre.porcentaje, 0)
  if (usados + porcentaje > 100 - ahorro) {
    throw error(`Has excedido el límite. Porcentaje disponible: ${100 - ahorro - usados}%.`)
  }
}

function sumarMeses(fecha: Date, meses: number) {
  const result = new Date(fecha)
  const dia = result.getDate()
  result.setDate(1)
  result.setMonth(result.getMonth() + meses)
  const ultimoDia = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()
  result.setDate(Math.min(dia, ultimoDia))
  return result
}

function crearDatosIniciales(email: string) {
  const datos = leerDatos(email)
  guardarDatos(datos, email)
}

export const apiClient = {
  auth: {
    registro: async (userData: {
      firstName: string
      lastName: string
      email: string
      password: string
      confirmPassword: string
    }) => {
      const email = userData.email.trim().toLowerCase()
      if (!userData.firstName.trim() || !userData.lastName.trim() || !email || !userData.password) {
        throw error('Todos los campos son obligatorios.')
      }
      if (userData.password !== userData.confirmPassword) {
        throw error('Las contraseñas no coinciden.')
      }
      if (userData.password.length < 6) {
        throw error('La contraseña debe tener al menos 6 caracteres.')
      }
      if (findStoredUser(email)) {
        throw error('El email ya está registrado.')
      }
      crearDatosIniciales(email)
      return {
        mensaje: 'Usuario registrado correctamente.',
        usuario: {
          firstName: userData.firstName.trim(),
          lastName: userData.lastName.trim(),
          email,
        },
      }
    },

    login: async (email: string, password: string) => {
      const user = findStoredUser(email)
      if (!user) throw error('Usuario no registrado')
      if (user.password !== password) throw error('Contraseña incorrecta.')
      return { mensaje: 'Inicio de sesión exitoso.', usuario: user }
    },

    logout: async () => ({ mensaje: 'Sesión cerrada.' }),

    obtenerPerfil: async (id: number) => {
      const user = getStoredUser()
      if (!user || (user.id !== undefined && user.id !== id)) {
        throw error('Usuario no encontrado.')
      }
      return user
    },

    actualizarPerfil: async (datos: Partial<AppUser>): Promise<{
      mensaje: string
      usuario: AppUser
      error?: string
    }> => {
      const user = getStoredUser()
      if (!user) throw error('Inicia sesión para actualizar tu perfil.')
      if (datos.password && datos.password.length < 6) {
        throw error('La contraseña debe tener al menos 6 caracteres.')
      }
      const updated = { ...user, ...datos, email: user.email }
      saveStoredUser(updated)
      return { mensaje: 'Perfil actualizado correctamente.', usuario: updated }
    },

    solicitarRecuperacion: async (email: string) => {
      const user = findStoredUser(email)
      if (!user) throw error('No existe una cuenta registrada con ese correo.')
      const datos = leerDatos(user.email.toLowerCase())
      const codigo = String(Math.floor(100000 + Math.random() * 900000))
      datos.codigoRecuperacion = codigo
      datos.expiraCodigo = Date.now() + 15 * 60 * 1000
      guardarDatos(datos, user.email.toLowerCase())
      return { mensaje: 'Código local generado. No se envió ningún correo.', codigo }
    },

    cambiarContrasena: async (datos: {
      email: string
      codigo: string
      nuevaContrasena: string
      confirmPassword: string
    }) => {
      if (datos.nuevaContrasena !== datos.confirmPassword) {
        throw error('Las contraseñas no coinciden.')
      }
      if (datos.nuevaContrasena.length < 6) {
        throw error('La contraseña debe tener al menos 6 caracteres.')
      }
      const user = findStoredUser(datos.email)
      const estado = leerDatos(datos.email.trim().toLowerCase())
      if (!user || estado.codigoRecuperacion !== datos.codigo || !estado.expiraCodigo || estado.expiraCodigo < Date.now()) {
        throw error('Código inválido o expirado.')
      }
      saveStoredUser({ ...user, password: datos.nuevaContrasena })
      estado.codigoRecuperacion = null
      estado.expiraCodigo = null
      guardarDatos(estado, user.email.toLowerCase())
      return { mensaje: 'Contraseña cambiada correctamente.', usuario: { email: user.email } }
    },
  },

  sobres: {
    obtener: async () => sobresActivos(leerDatos()),

    crear: async (datos: { nombre: string; porcentaje: number }): Promise<{
      mensaje: string
      sobre: Sobre
      error?: string
      status?: number
    }> => {
      const estado = leerDatos()
      const nombre = datos.nombre.trim()
      if (!nombre || !Number.isFinite(datos.porcentaje) || datos.porcentaje <= 0) {
        throw error('Ingresa un nombre y un porcentaje mayor a 0.')
      }
      if (estado.sobres.some(s => s.activo && s.nombre.toLowerCase() === nombre.toLowerCase())) {
        throw error('Ya existe un sobre con ese nombre.')
      }
      if (!estado.sobres.some(s => s.esAhorro && s.activo)) {
        throw error('No existe el sobre de ahorro.')
      }
      validarPorcentaje(estado.sobres, -1, datos.porcentaje)
      const residuo = estado.sobres.find(s => s.activo && esResiduo(s))
      const sobre: Sobre = {
        id: estado.siguienteSobreId++,
        nombre,
        porcentaje: datos.porcentaje,
        saldo: residuo?.saldo ?? 0,
        esAhorro: false,
        activo: true,
        esAutomatico: ['agua', 'luz'].includes(nombre.toLowerCase()),
        montoAutomatico: 0,
        frecuenciaAutomatica: 'mensual',
        fechaBloqueo: null,
        tiempoBloqueoMeses: 0,
      }
      if (residuo) {
        residuo.saldo = 0
        residuo.activo = false
      }
      estado.sobres.push(sobre)
      guardarDatos(estado)
      return { mensaje: 'Sobre creado correctamente.', sobre, status: 201 }
    },

    configurarAhorro: async (porcentaje: number, tiempoBloqueoMeses: number): Promise<{
      mensaje: string
      ahorro: Sobre
      error?: string
    }> => {
      const estado = leerDatos()
      const ahorro = estado.sobres.find(s => s.esAhorro && s.activo)
      if (!ahorro) throw error('No existe sobre de ahorro para este usuario.')
      if (ahorro.porcentaje > 0) throw error('El porcentaje del ahorro ya fue configurado y no se puede cambiar.')
      if (!Number.isFinite(porcentaje) || porcentaje <= 0 || porcentaje >= 100) {
        throw error('El porcentaje debe estar entre 1 y 99.')
      }
      if (!Number.isInteger(tiempoBloqueoMeses) || tiempoBloqueoMeses < 1 || tiempoBloqueoMeses > 60) {
        throw error('El tiempo de bloqueo debe estar entre 1 y 60 meses.')
      }
      ahorro.porcentaje = porcentaje
      ahorro.tiempoBloqueoMeses = tiempoBloqueoMeses
      ahorro.fechaBloqueo = sumarMeses(new Date(), tiempoBloqueoMeses).toISOString()
      guardarDatos(estado)
      return { mensaje: 'Ahorro configurado correctamente.', ahorro }
    },

    actualizarPorcentajes: async (sobres: Array<{ id: number; porcentaje: number }>) => {
      const estado = leerDatos()
      const ahorro = estado.sobres.find(s => s.esAhorro)?.porcentaje ?? 0
      const esperado = 100 - ahorro
      if (sobres.reduce((total, sobre) => total + sobre.porcentaje, 0) !== esperado) {
        throw error(`Los porcentajes deben sumar exactamente ${esperado}%.`)
      }
      for (const sobre of sobres) {
        const actual = obtenerSobre(estado, sobre.id)
        if (!actual || actual.esAhorro || esResiduo(actual)) throw error('Sobre no encontrado.')
        validarPorcentaje(estado.sobres, actual.id, sobre.porcentaje)
        actual.porcentaje = sobre.porcentaje
      }
      guardarDatos(estado)
      return { mensaje: 'Porcentajes actualizados correctamente.', sobres: sobresActivos(estado) }
    },

    actualizarPorcentajeSobre: async (id: number, porcentaje: number) => {
      const estado = leerDatos()
      const sobre = obtenerSobre(estado, id)
      if (!sobre || sobre.esAhorro || esResiduo(sobre)) throw error('Sobre no encontrado.')
      validarPorcentaje(estado.sobres, id, porcentaje)
      sobre.porcentaje = porcentaje
      guardarDatos(estado)
      return { mensaje: 'Porcentaje actualizado correctamente.', sobre }
    },

    actualizarSobre: async (id: number, datos: { nombre: string; porcentaje: number }) => {
      const estado = leerDatos()
      const sobre = obtenerSobre(estado, id)
      const nombre = datos.nombre.trim()
      if (!sobre || sobre.esAhorro || esResiduo(sobre)) throw error('Sobre no encontrado.')
      if (!nombre) throw error('El nombre del sobre es obligatorio.')
      if (estado.sobres.some(s => s.activo && s.id !== id && s.nombre.toLowerCase() === nombre.toLowerCase())) {
        throw error('Ya existe un sobre con ese nombre.')
      }
      validarPorcentaje(estado.sobres, id, datos.porcentaje)
      sobre.nombre = nombre
      sobre.porcentaje = datos.porcentaje
      sobre.esAutomatico = ['agua', 'luz'].includes(nombre.toLowerCase())
      guardarDatos(estado)
      return { mensaje: 'Sobre actualizado correctamente.', sobre }
    },

    eliminar: async (id: number) => {
      const estado = leerDatos()
      const sobre = obtenerSobre(estado, id)
      if (!sobre || sobre.esAhorro || esResiduo(sobre)) throw error('No se puede eliminar este sobre.')
      let residuo = estado.sobres.find(s => s.activo && esResiduo(s))
      if (!residuo) {
        residuo = {
          id: estado.siguienteSobreId++,
          nombre: 'Residuo',
          porcentaje: 0,
          saldo: 0,
          esAhorro: false,
          activo: true,
          esAutomatico: false,
          montoAutomatico: 0,
          frecuenciaAutomatica: 'mensual',
          fechaBloqueo: null,
          tiempoBloqueoMeses: 0,
        }
        estado.sobres.push(residuo)
      }
      residuo.saldo = redondear(residuo.saldo + sobre.saldo)
      sobre.saldo = 0
      sobre.activo = false
      guardarDatos(estado)
      return { mensaje: 'Sobre eliminado y saldo transferido a Residuo.' }
    },
  },

  ingresos: {
    obtener: async () => {
      const estado = leerDatos()
      const historial = estado.movimientos.filter(m => m.tipo === 'Ingreso')
      return {
        monto: historial.reduce((total, movimiento) => total + movimiento.monto, 0),
        historial,
      }
    },

    actualizar: async (monto: number, origen = 'Ingreso general') => {
      const estado = leerDatos()
      if (!Number.isFinite(monto) || monto <= 0) throw error('Ingresa un monto válido.')
      const ahorro = estado.sobres.find(s => s.esAhorro && s.activo)
      if (!ahorro || ahorro.porcentaje === 0) throw error('Debes configurar el ahorro primero.')
      const ingreso = redondear(monto)
      ahorro.saldo = redondear(ahorro.saldo + ingreso * ahorro.porcentaje / 100)
      const sobresNormales = estado.sobres.filter(s => s.activo && !s.esAhorro && !esResiduo(s))
      for (const sobre of sobresNormales) {
        sobre.saldo = redondear(sobre.saldo + ingreso * sobre.porcentaje / 100)
      }
      const porcentajeResidual = Math.max(0, 100 - ahorro.porcentaje - sobresNormales.reduce((total, s) => total + s.porcentaje, 0))
      const montoResidual = redondear(ingreso * porcentajeResidual / 100)
      if (montoResidual > 0) {
        let residuo = estado.sobres.find(s => s.activo && esResiduo(s))
        if (!residuo) {
          residuo = {
            id: estado.siguienteSobreId++,
            nombre: 'Residuo',
            porcentaje: porcentajeResidual,
            saldo: 0,
            esAhorro: false,
            activo: true,
            esAutomatico: false,
            montoAutomatico: 0,
            frecuenciaAutomatica: 'mensual',
            fechaBloqueo: null,
            tiempoBloqueoMeses: 0,
          }
          estado.sobres.push(residuo)
        }
        residuo.saldo = redondear(residuo.saldo + montoResidual)
      }
      crearMovimiento(estado, {
        tipo: 'Ingreso',
        monto: ingreso,
        concepto: `Ingreso - ${origen}`,
        sobreId: null,
        sobreNombre: null,
      })
      guardarDatos(estado)
      return { mensaje: 'Ingreso local registrado y distribuido.', ingreso: { monto: ingreso }, sobres: sobresActivos(estado) }
    },

    obtenerHistorialCompleto: async () => ({
      historial: leerDatos().movimientos.map(movimiento => ({
        id: `${movimiento.tipo.toLowerCase()}-${movimiento.id}`,
        tipo: movimiento.tipo.toLowerCase(),
        fecha: movimiento.fecha,
        concepto: movimiento.concepto,
        monto: movimiento.tipo === 'Retiro' ? -movimiento.monto : movimiento.monto,
        sobreAsociado: movimiento.sobreNombre ?? 'Distribución',
      })).reverse(),
    }),
  },

  retiros: {
    obtenerRetiros: async () => leerDatos().movimientos
      .filter(movimiento => movimiento.tipo === 'Retiro')
      .map(movimiento => ({
        id: movimiento.id,
        sobreId: movimiento.sobreId,
        sobreNombre: movimiento.sobreNombre ?? 'Sobre',
        monto: movimiento.monto,
        fecha: movimiento.fecha,
        estado: 'completado',
      })),

    realizarRetiro: async (sobreId: number, monto: number) => {
      const estado = leerDatos()
      if (!Number.isFinite(monto) || monto <= 0) throw error('El monto debe ser mayor a 0.')
      const sobre = obtenerSobre(estado, sobreId)
      if (!sobre) throw error('Sobre no encontrado.')
      if (sobre.esAhorro) {
        if (!sobre.fechaBloqueo) throw error('El sobre de ahorro no tiene fecha de desbloqueo configurada.')
        const desbloqueo = new Date(sobre.fechaBloqueo)
        if (new Date() < desbloqueo) {
          const diasRestantes = Math.ceil((desbloqueo.getTime() - Date.now()) / 86400000)
          const bloqueoError = error(`El sobre de ahorro está bloqueado. Faltan ${diasRestantes} días.`) as ErrorRetiro
          bloqueoError.bloqueado = true
          bloqueoError.diasRestantes = diasRestantes
          bloqueoError.fechaDesbloqueo = sobre.fechaBloqueo
          throw bloqueoError
        }
      }
      const retiro = redondear(monto)
      if (sobre.saldo < retiro) throw error(`Saldo insuficiente. Disponible: $${sobre.saldo}`)
      sobre.saldo = redondear(sobre.saldo - retiro)
      crearMovimiento(estado, {
        tipo: 'Retiro',
        monto: retiro,
        concepto: `Retiro de ${sobre.nombre}`,
        sobreId: sobre.id,
        sobreNombre: sobre.nombre,
      })
      guardarDatos(estado)
      return { mensaje: 'Retiro realizado correctamente.', nuevoSaldo: sobre.saldo }
    },

    obtenerRetirosSobre: async (sobreId: number) => leerDatos().movimientos
      .filter(movimiento => movimiento.tipo === 'Retiro' && movimiento.sobreId === sobreId),
  },
}
