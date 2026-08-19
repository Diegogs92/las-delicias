<#
.SYNOPSIS
    Trae la ventana del panel al frente cuando entra un pedido de la tienda virtual.

.DESCRIPTION
    ─────────────────────────────────────────────────────────────────────────
    POR QUE ESTO VIVE FUERA DEL NAVEGADOR

    Ninguna API del navegador levanta una ventana sola. La unica excepcion es
    `client.focus()` adentro del `notificationclick` de un service worker
    (public/sw.js), y esa necesita que alguien toque la burbuja.

    Un proceso de Windows SI puede pedir el foco. Por eso esto es un script y
    no codigo de la app.

    ─────────────────────────────────────────────────────────────────────────
    QUE HACE

    Consulta /api/tienda-virtual/orders cada N segundos. Cuando aparece un
    pedido en `pendiente_comprobante` que no habia visto antes, busca la
    ventana del panel y la trae adelante de todo.

    No necesita credenciales: ese GET es publico.

    ─────────────────────────────────────────────────────────────────────────
    LIMITE DE WINDOWS QUE CONVIENE SABER

    Windows tampoco deja que cualquier proceso robe el foco: hay un bloqueo
    (foreground lock) que hace que `SetForegroundWindow` a secas devuelva true
    y no haga nada, o que solo parpadee el boton de la barra de tareas.

    El rodeo estandar es `AttachThreadInput`: el script se engancha al hilo de
    la ventana que HOY tiene el foco, y mientras dura ese enganche Windows lo
    trata como parte de la misma "sesion de entrada" y le permite el cambio.
    Es lo que hacen las apps de escritorio que necesitan lo mismo.

.PARAMETER UrlBase
    Origen de la app. Por defecto el de produccion.

.PARAMETER IntervaloSegundos
    Cada cuanto consulta. 10s por defecto: el poll del panel usa 15s, asi que
    esto no agrega carga significativa.

.PARAMETER TituloVentana
    Texto que tiene que contener el titulo de la ventana a levantar.

.PARAMETER Verbose
    Muestra cada consulta. Sin esto solo habla cuando pasa algo.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\traer-panel-al-frente.ps1

.EXAMPLE
    # Contra el server de desarrollo
    .\scripts\traer-panel-al-frente.ps1 -UrlBase http://localhost:3000 -Verbose

.NOTES
    ─────────────────────────────────────────────────────────────────────────
    ARRANCAR SOLO CON WINDOWS

    Opcion A — Programador de tareas (recomendada). Sobrevive a cierres de
    sesion y se puede ver, parar y reiniciar desde una interfaz:

        Crear tarea basica
          Desencadenador : Al iniciar sesion
          Accion         : Iniciar un programa
          Programa       : powershell.exe
          Argumentos     : -ExecutionPolicy Bypass -NoProfile -WindowStyle Hidden -File "C:\ruta\al\repo\scripts\traer-panel-al-frente.ps1"

        En Condiciones, DESTILDAR "Iniciar la tarea solo si el equipo esta
        conectado a la corriente alterna". Si no, en una notebook con bateria
        no arranca nunca.

        La tarea tiene que correr en la sesion del usuario. NO marcar "Ejecutar
        aunque el usuario no haya iniciado sesion": un proceso fuera de la
        sesion interactiva no puede tocar el foco de ninguna ventana, asi que
        el script quedaria corriendo sin poder hacer lo unico que hace.

    Opcion B — Carpeta de inicio. Mas simple, menos control:

        Win+R -> shell:startup -> crear ahi un acceso directo con el mismo
        comando de arriba.

    ─────────────────────────────────────────────────────────────────────────
    SI NO FUNCIONA

    - "No encontre ninguna ventana": la app tiene que estar ABIERTA. Esto
      levanta una ventana que ya existe, no abre la app.
    - El titulo sale del <title> de la pagina. Si se renombra el panel, hay
      que pasar -TituloVentana con el texto nuevo.
    - Windows rechaza el cambio de foco si hay una aplicacion en pantalla
      completa exclusiva adelante. Ahi la ventana queda parpadeando en la barra
      de tareas: es el comportamiento del sistema y no se puede forzar mas.
#>

[CmdletBinding()]
param(
    [string]$UrlBase = 'https://lasdeliciastucuman.com.ar',
    [ValidateRange(3, 300)]
    [int]$IntervaloSegundos = 10,
    [string]$TituloVentana = 'Las Delicias'
)

$ErrorActionPreference = 'Stop'
# Sin Set-StrictMode a proposito: en modo estricto, leer una propiedad que la
# API no devolvio (un pedido sin `estado`, por ejemplo) tira en vez de dar
# $null, y este script tiene que sobrevivir a respuestas raras, no cortarse.

# ── Win32 ────────────────────────────────────────────────────────────────
# PowerShell no expone nada de esto. Va por P/Invoke.
if (-not ('Win32.Ventanas' -as [type])) {
    Add-Type -Namespace 'Win32' -Name 'Ventanas' -MemberDefinition @'
    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr param);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowTextW(IntPtr hWnd, System.Text.StringBuilder texto, int max);

    [DllImport("user32.dll")]
    public static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int comando);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);

    [DllImport("user32.dll")]
    public static extern bool AttachThreadInput(uint hiloOrigen, uint hiloDestino, bool enganchar);

    [DllImport("kernel32.dll")]
    public static extern uint GetCurrentThreadId();

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr param);
'@
}

$SW_RESTORE = 9

function Get-VentanasVisibles {
    $encontradas = New-Object System.Collections.ArrayList

    $callback = [Win32.Ventanas+EnumWindowsProc] {
        param([IntPtr]$hWnd, [IntPtr]$param)

        if (-not [Win32.Ventanas]::IsWindowVisible($hWnd)) { return $true }

        $largo = [Win32.Ventanas]::GetWindowTextLength($hWnd)
        if ($largo -le 0) { return $true }

        $sb = New-Object System.Text.StringBuilder ($largo + 1)
        [void][Win32.Ventanas]::GetWindowTextW($hWnd, $sb, $sb.Capacity)

        # El proceso no se resuelve aca: `Get-Process` por cada ventana
        # visible es caro y la mayoria se descarta despues por titulo.
        [void]$encontradas.Add([pscustomobject]@{
            Handle = $hWnd
            Titulo = $sb.ToString()
        })
        return $true
    }

    [void][Win32.Ventanas]::EnumWindows($callback, [IntPtr]::Zero)
    return $encontradas
}

function Find-VentanaPanel {
    param([string]$Titulo)

    # Solo navegadores: una PWA instalada corre adentro de chrome.exe o
    # msedge.exe. Filtrar por proceso evita levantar, por ejemplo, la ventana
    # del editor que casualmente tiene el proyecto abierto y el mismo titulo.
    $navegadores = @('chrome', 'msedge', 'brave', 'vivaldi')

    foreach ($v in (Get-VentanasVisibles | Where-Object { $_.Titulo -like "*$Titulo*" })) {
        $idProceso = 0
        [void][Win32.Ventanas]::GetWindowThreadProcessId($v.Handle, [ref]$idProceso)

        $proceso = $null
        try { $proceso = (Get-Process -Id $idProceso -ErrorAction Stop).ProcessName } catch { }

        if ($proceso -and ($navegadores -contains $proceso)) {
            return [pscustomobject]@{ Handle = $v.Handle; Titulo = $v.Titulo; Proceso = $proceso }
        }
    }
    return $null
}

function Invoke-TraerAlFrente {
    param([IntPtr]$Handle)

    # Si esta minimizada, restaurar primero: SetForegroundWindow sobre una
    # ventana minimizada la enfoca sin mostrarla.
    if ([Win32.Ventanas]::IsIconic($Handle)) {
        [void][Win32.Ventanas]::ShowWindow($Handle, $SW_RESTORE)
    }

    $ventanaActual = [Win32.Ventanas]::GetForegroundWindow()

    # Ya estaba adelante: no hay nada que hacer y forzarlo solo hace parpadear.
    if ($ventanaActual -eq $Handle) { return $true }

    $hiloPropio = [Win32.Ventanas]::GetCurrentThreadId()
    $idProcesoAjeno = 0
    $hiloAjeno = [Win32.Ventanas]::GetWindowThreadProcessId($ventanaActual, [ref]$idProcesoAjeno)

    $enganchado = $false
    try {
        if ($hiloAjeno -ne 0 -and $hiloAjeno -ne $hiloPropio) {
            $enganchado = [Win32.Ventanas]::AttachThreadInput($hiloPropio, $hiloAjeno, $true)
        }

        [void][Win32.Ventanas]::BringWindowToTop($Handle)
        [void][Win32.Ventanas]::SetForegroundWindow($Handle)
    }
    finally {
        if ($enganchado) {
            [void][Win32.Ventanas]::AttachThreadInput($hiloPropio, $hiloAjeno, $false)
        }
    }

    # El valor de retorno de SetForegroundWindow miente cuando el bloqueo de
    # Windows lo rechaza: devuelve true igual. Se verifica mirando quien quedo
    # adelante de verdad.
    Start-Sleep -Milliseconds 120
    return ([Win32.Ventanas]::GetForegroundWindow() -eq $Handle)
}

function Get-PedidosPendientes {
    param([string]$Url)

    $respuesta = Invoke-RestMethod -Uri $Url -Method Get -TimeoutSec 20 -Headers @{
        'Cache-Control' = 'no-cache'
    }

    if (-not $respuesta.ok) { throw 'La API respondio sin ok.' }

    return @($respuesta.orders | Where-Object { $_.estado -eq 'pendiente_comprobante' })
}

# ── Bucle ────────────────────────────────────────────────────────────────

$endpoint = "$($UrlBase.TrimEnd('/'))/api/tienda-virtual/orders"
$vistos = New-Object System.Collections.Generic.HashSet[string]
$baseline = $false
$fallosSeguidos = 0

Write-Host "Vigilando $endpoint cada ${IntervaloSegundos}s." -ForegroundColor Cyan
Write-Host "Ventana objetivo: titulo que contenga '$TituloVentana'." -ForegroundColor Cyan
Write-Host 'Ctrl+C para cortar.' -ForegroundColor DarkGray

while ($true) {
    try {
        $pendientes = Get-PedidosPendientes -Url $endpoint
        $fallosSeguidos = 0

        # Primera vuelta: se siembra lo que ya estaba como visto. Sin esto, al
        # arrancar el script con pedidos viejos sin confirmar, levantaria la
        # ventana de una por pedidos de ayer.
        if (-not $baseline) {
            foreach ($p in $pendientes) { [void]$vistos.Add([string]$p.id) }
            $baseline = $true
            Write-Host "Arranque: $($pendientes.Count) pendiente(s) ya en pantalla, no se avisa por estos." -ForegroundColor DarkGray
        }
        else {
            $nuevos = @($pendientes | Where-Object { -not $vistos.Contains([string]$_.id) })
            foreach ($p in $nuevos) { [void]$vistos.Add([string]$p.id) }

            if ($nuevos.Count -gt 0) {
                $ids = ($nuevos | ForEach-Object { $_.id }) -join ', '
                Write-Host "$(Get-Date -Format 'HH:mm:ss')  Pedido nuevo: $ids" -ForegroundColor Green

                $ventana = Find-VentanaPanel -Titulo $TituloVentana
                if ($null -eq $ventana) {
                    Write-Warning "No encontre ninguna ventana de navegador con '$TituloVentana' en el titulo. Esta abierta la app?"
                }
                elseif (Invoke-TraerAlFrente -Handle $ventana.Handle) {
                    Write-Host "  -> ventana al frente ($($ventana.Proceso)): $($ventana.Titulo)" -ForegroundColor Green
                }
                else {
                    # Pasa si hay una pantalla completa exclusiva adelante o si
                    # el usuario esta tecleando en otra app justo en ese momento.
                    Write-Warning '  -> Windows rechazo el cambio de foco. La ventana quedo parpadeando en la barra.'
                }
            }
            elseif ($VerbosePreference -ne 'SilentlyContinue') {
                Write-Verbose "$(Get-Date -Format 'HH:mm:ss')  sin novedades ($($pendientes.Count) pendiente(s))"
            }
        }
    }
    catch {
        $fallosSeguidos++
        # Ruido controlado: si se cae internet no queremos una pared de rojo.
        # Avisa el primero y despues cada 10.
        if ($fallosSeguidos -eq 1 -or $fallosSeguidos % 10 -eq 0) {
            Write-Warning "$(Get-Date -Format 'HH:mm:ss')  fallo la consulta ($fallosSeguidos seguidas): $($_.Exception.Message)"
        }
    }

    Start-Sleep -Seconds $IntervaloSegundos
}
