import { createRouter, createWebHistory } from 'vue-router'
import LoginView from '../views/LoginView.vue'
import OrderCreateView from '../views/orders/OrderCreateView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: (to) => {
        // Redirect based on stored role or default to login
        const userInfoStr = localStorage.getItem('user_info')
        if (userInfoStr) {
          try {
            const user = JSON.parse(userInfoStr)
            if (user?.role === 'production') return { name: 'production-summary' }
            if (user?.role === 'KITCHEN_DISPLAY') return { name: 'kitchen-display' }
            if (user?.role === 'RetailManager') return { name: 'pos-shipments' }
            if (user?.role === 'OPERATIONS_MANAGER') return { name: 'operations-report' }
            if (user?.role === 'SUPPLY_CHAIN_MANAGER') return { name: 'providers-list' }
            if (user?.role === 'WAREHOUSE_RECEIVER') return { name: 'bodega-mes' }
            if (user?.role === 'COLLABORATOR') return { name: 'collaboration' }
            if (user?.role === 'superadmin') return { name: 'superadmin-dashboard' }
            return { name: 'create-order' }
          } catch (e) {
            return { name: 'login' }
          }
        }
        return { name: 'login' }
      }
    },
    {
      path: '/orders',
      name: 'list-orders',
      component: () => import('../views/orders/OrderListView.vue'), // Lazy load
      meta: { requiresAuth: true, title: 'Lista de Pedidos' }
    },
    {
      path: '/orders/create',
      redirect: to => ({ name: 'create-order', query: to.query })
    },
    {
      path: '/orders/new',
      name: 'create-order',
      component: OrderCreateView,
      meta: { requiresAuth: true, title: 'Nuevo Pedido' }
    },
    {
      path: '/orders/link/new',
      name: 'create-link-order',
      component: () => import('../views/orders/OrderLinkCreateView.vue'),
      meta: { requiresAuth: true, title: 'Venta con link' }
    },
    {
      path: '/orders/reservas',
      name: 'reservas',
      component: () => import('../views/orders/reservas/ReservasView.vue'),
      meta: { requiresAuth: true, title: 'Reservas sin pago' }
    },
    {
      path: '/orders/:id',
      name: 'order-detail',
      component: () => import('../views/orders/OrderDetailView.vue'),
      meta: { requiresAuth: true, title: 'Detalle de Pedido' },
      beforeEnter: (to, from, next) => {
        if (to.params.id === 'create' || to.params.id === 'new') {
          next({ name: 'create-order', query: to.query });
        } else {
          next();
        }
      }
    },
    {
      path: '/reports/sales-by-responsible',
      name: 'sales-by-responsible',
      component: () => import('../views/reports/SalesByResponsibleView.vue'),
      meta: { requiresAuth: true, title: 'Reporte de Ventas' }
    },
    {
      path: '/reports/asistente-ventas',
      name: 'sales-assistant',
      component: () => import('../views/reports/sales-assistant/SalesAssistantView.vue'),
      meta: { requiresAuth: true, title: 'Asistente de ventas' }
    },
    {
      path: '/reports/delivery',
      name: 'delivery-report',
      component: () => import('../views/reports/DeliveryReportView.vue'),
      meta: { requiresAuth: true, title: 'Reporte de Transporte' }
    },
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { title: 'Iniciar Sesión' }
    },
    {
      // Portal del conector MCP de Claude: sesión propia, sin el menú de la app interna.
      path: '/mcp',
      name: 'mcp-portal',
      component: () => import('../views/mcp/McpPortalView.vue'),
      meta: { title: 'Conector Claude', standalone: true }
    },
    {
      // Claude manda aquí al conectar (OAuth): iniciar sesión y autorizar.
      path: '/mcp/autorizar',
      name: 'mcp-authorize',
      component: () => import('../views/mcp/McpAuthorizeView.vue'),
      meta: { title: 'Autorizar Claude', standalone: true }
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('../views/ResetPasswordView.vue'),
      meta: { title: 'Restablecer Contraseña' }
    },
    {
      path: '/production',
      redirect: '/production/summary'
    },
    {
      path: '/production/summary',
      name: 'production-summary',
      component: () => import('../views/production/ProductionItemsSummaryView.vue'),
      meta: { requiresAuth: true, role: 'production', title: 'Resumen de Producción' }
    },
    {
      path: '/production/orders',
      name: 'production-orders',
      component: () => import('../views/production/ProductionOrdersView.vue'),
      meta: { requiresAuth: true, role: 'production', title: 'Órdenes de Producción' }
    },
    {
      path: '/production/future-sales',
      name: 'production-future-sales',
      component: () => import('../views/production/ProductionFutureSalesView.vue'),
      meta: { requiresAuth: true, role: 'production', title: 'Ventas a futuro' }
    },
    {
      path: '/production/entry',
      name: 'production-entry',
      component: () => import('../views/production/ProductionEntryView.vue'),
      meta: { requiresAuth: true, role: 'production', title: 'Ingreso de Producción' }
    },
    {
      path: '/production/reports',
      name: 'production-reports',
      component: () => import('../views/production/ProductionReportsView.vue'),
      meta: { requiresAuth: true, role: 'production', title: 'Reportes de Producción' }
    },
    {
      path: '/production/kitchen',
      name: 'kitchen-display',
      component: () => import('../views/production/KitchenDisplayView.vue'),
      meta: { requiresAuth: true, role: 'KITCHEN_DISPLAY', title: 'Pantalla Cocina' }
    },
    // Supply Chain Routes
    {
      path: '/supply-chain',
      redirect: '/supply-chain/summary',
    },
    {
      path: '/supply-chain/summary',
      name: 'inventory-summary',
      component: () => import('../views/SupplyChain/InventorySummaryView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Resumen de Inventario' }
    },
    {
      path: '/supply-chain/providers',
      name: 'providers-list',
      component: () => import('../views/SupplyChain/ProvidersView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Proveedores' }
    },
    {
      path: '/supply-chain/providers/:id',
      name: 'provider-detail',
      component: () => import('../views/SupplyChain/ProviderDetailView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Detalle de Proveedor' }
    },
    {
      path: '/supply-chain/materials',
      name: 'materials-list',
      component: () => import('../views/SupplyChain/RawMaterialsView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Materia Prima' }
    },
    {
      path: '/supply-chain/categories',
      name: 'supply-categories',
      component: () => import('../views/SupplyChain/CategoriesView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Categorías' }
    },
    {
      path: '/supply-chain/warehouse',
      name: 'warehouse',
      component: () => import('../views/SupplyChain/WarehouseView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Bodega' }
    },
    {
      path: '/supply-chain/points',
      name: 'warehouse-points',
      component: () => import('../views/SupplyChain/LocationPointsView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Puntos de Entrega' }
    },
    {
      path: '/supply-chain/orders',
      name: 'supplier-orders-history',
      component: () => import('../views/SupplyChain/SupplierOrderHistoryView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Historial de Pedidos' }
    },
    {
      path: '/supply-chain/invoices',
      name: 'supply-chain-invoices',
      component: () => import('../views/SupplyChain/InvoicesView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Facturas de Compra' }
    },
    {
      path: '/supply-chain/payables',
      name: 'supply-payables',
      component: () => import('../views/SupplyChain/PayablesView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Cuentas por Pagar' }
    },
    // ── Bodega (usuario bodega@nicole.com.ec, rol WAREHOUSE_RECEIVER) ──
    {
      path: '/bodega',
      name: 'bodega-mes',
      component: () => import('../views/Bodega/BodegaMesView.vue'),
      meta: { requiresAuth: true, role: 'WAREHOUSE_RECEIVER', title: 'Bodega · Este mes' }
    },
    {
      path: '/bodega/ingreso',
      name: 'bodega-ingreso',
      component: () => import('../views/Bodega/BodegaIngresoView.vue'),
      meta: { requiresAuth: true, role: 'WAREHOUSE_RECEIVER', title: 'Nuevo ingreso' }
    },
    {
      path: '/bodega/fichas',
      name: 'bodega-fichas',
      component: () => import('../views/Bodega/BodegaFichasView.vue'),
      meta: { requiresAuth: true, role: 'WAREHOUSE_RECEIVER', title: 'Fichas de ingreso' }
    },
    {
      path: '/bodega/enviar',
      name: 'bodega-envio',
      component: () => import('../views/Bodega/BodegaEnvioView.vue'),
      meta: { requiresAuth: true, role: 'WAREHOUSE_RECEIVER', title: 'Enviar a producción' }
    },
    {
      path: '/bodega/inventario',
      name: 'bodega-inventario',
      component: () => import('../views/Bodega/BodegaInventarioView.vue'),
      meta: { requiresAuth: true, role: 'WAREHOUSE_RECEIVER', title: 'Inventario de bodega' }
    },
    {
      path: '/bodega/meses',
      name: 'bodega-meses',
      component: () => import('../views/Bodega/BodegaMesesView.vue'),
      meta: { requiresAuth: true, role: 'WAREHOUSE_RECEIVER', title: 'Meses anteriores' }
    },
    {
      path: '/bodega/mas',
      name: 'bodega-mas',
      component: () => import('../views/Bodega/BodegaMasView.vue'),
      meta: { requiresAuth: true, role: 'WAREHOUSE_RECEIVER', title: 'Bodega' }
    },
    {
      path: '/supply-chain/receptions',
      name: 'supply-receptions',
      component: () => import('../views/SupplyChain/ReceptionsView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Recepción de Mercadería' }
    },
    {
      path: '/supply-chain/requisitions',
      name: 'supply-requisitions',
      component: () => import('../views/SupplyChain/RequisitionsView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Requerimientos Internos' }
    },
    {
      path: '/supply-chain/loans',
      name: 'supply-loans',
      component: () => import('../views/SupplyChain/LoansView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Préstamos entre Bodegas' }
    },
    {
      path: '/supply-chain/reports',
      name: 'supply-reports',
      component: () => import('../views/SupplyChain/WarehouseReportsView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Reportes de Bodega' }
    },
    {
      path: '/supply-chain/team',
      name: 'supply-team',
      component: () => import('../views/admin/ManagementUsersView.vue'),
      meta: { requiresAuth: true, role: 'SUPPLY_CHAIN_MANAGER', title: 'Equipo de Bodega' }
    },
    {
      path: '/production/requisitions',
      name: 'production-requisitions',
      component: () => import('../views/production/RequisitionCreateView.vue'),
      meta: { requiresAuth: true, role: 'production', title: 'Pedir a Bodega' }
    },
    {
      path: '/production/inventory',
      name: 'production-inventory',
      component: () => import('../views/inventory/InventoryCountView.vue'),
      meta: { requiresAuth: true, role: 'production', title: 'Toma de inventario' }
    },
    {
      path: '/production/inventory/movement',
      name: 'production-inventory-movement',
      component: () => import('../views/inventory/InventoryMovementView.vue'),
      meta: { requiresAuth: true, role: 'production', title: 'Movimiento de inventario' }
    },
    // Operations Manager Routes
    {
      path: '/operations/report',
      name: 'operations-report',
      component: () => import('../views/operations/OperationsReportView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Resumen del Día' }
    },
    {
      path: '/operations/sales',
      name: 'operations-sales',
      component: () => import('../views/operations/OperationsSalesView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Ventas del Día' }
    },
    {
      path: '/operations/losses',
      name: 'operations-losses',
      component: () => import('../views/operations/OperationsLossesView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Bajas del Día' }
    },
    {
      path: '/operations/discrepancies',
      name: 'operations-discrepancies',
      component: () => import('../views/operations/OperationsDiscrepanciesView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Descuadres' }
    },
    {
      path: '/operations/initial-inventory',
      name: 'operations-initial-inventory',
      component: () => import('../views/operations/OperationsInitialInventoryView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Inventario inicial' }
    },
    {
      path: '/operations/closings',
      name: 'operations-closings',
      component: () => import('../views/operations/OperationsClosingsView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Detalle del Día' }
    },
    {
      path: '/operations/production-history',
      name: 'operations-production-history',
      component: () => import('../views/operations/OperationsProductionHistoryView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Histórico de Producción' }
    },
    {
      path: '/operations/production-history/:id',
      name: 'operations-production-operator',
      component: () => import('../views/operations/OperationsProductionOperatorView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Ficha del Operario' }
    },
    {
      path: '/operations/operators',
      name: 'operations-operators',
      component: () => import('../views/operations/OperationsOperatorsView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Operarios' }
    },
    // Inventarios (toma de los lunes): la toma la ven Operaciones y Producción; Ajustes generales (catálogo de
    // inventario e Ingreso de producción), solo Operaciones
    {
      path: '/operations/inventory',
      name: 'operations-inventory',
      component: () => import('../views/inventory/InventoryCountView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Toma de inventario' }
    },
    {
      path: '/operations/inventory/movement',
      name: 'operations-inventory-movement',
      component: () => import('../views/inventory/InventoryMovementView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Movimiento de inventario' }
    },
    {
      path: '/operations/inventory/settings',
      name: 'operations-inventory-settings',
      component: () => import('../views/inventory/InventorySettingsView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Ajustes generales' }
    },
    // Puntos de Venta para el Jefe de Operaciones (misma pantalla que /settings/branches):
    // crear sucursales, nombre, empresa (La Finestra / Sucrenda), activar y desactivar.
    {
      path: '/operations/branches',
      name: 'operations-branches',
      component: () => import('../views/settings/BranchManagementView.vue'),
      meta: { requiresAuth: true, role: 'OPERATIONS_MANAGER', title: 'Puntos de Venta' }
    },
    // POS / RetailManager Routes
    {
      path: '/pos/shipments',
      name: 'pos-shipments',
      component: () => import('../views/pos/IncomingShipmentsView.vue'),
      meta: { requiresAuth: true, role: 'RetailManager', title: 'Recepción de Pedidos' }
    },
    {
      path: '/pos/restock-form',
      name: 'pos-restock-form',
      component: () => import('../views/pos/RestockDailyForm.vue'),
      meta: { requiresAuth: true, role: 'RetailManager', title: 'Cierre de Producción' }
    },
    {
      path: '/pos/restock-management',
      name: 'pos-restock-management',
      component: () => import('../views/pos/RestockManagementView.vue'),
      meta: { requiresAuth: true, role: 'RetailManager', title: 'Configuración Stock' }
    },
    {
      path: '/admin/users',
      name: 'manage-users',
      component: () => import('../views/admin/ManagementUsersView.vue'),
      meta: { requiresAuth: true, role: 'SALES_MANAGER', title: 'Gestión de Equipo' }
    },
    {
      path: '/settings/branches',
      name: 'settings-branches',
      component: () => import('../views/settings/BranchManagementView.vue'),
      meta: { requiresAuth: true, role: 'SALES_MANAGER', title: 'Puntos de Venta' }
    },
    {
      // Panel de la colaboración Panettone de Autor × Michela Pincay (rol COLLABORATOR, solo lectura).
      path: '/admin/colaboracion',
      name: 'collaboration',
      component: () => import('../views/collaboration/CollaborationView.vue'),
      meta: { requiresAuth: true, title: 'Panel de ventas · Panettone de Autor' }
    },
    {
      path: '/admin/dashboard',
      name: 'superadmin-dashboard',
      component: () => import('../views/admin/SuperAdminDashboard.vue'),
      meta: { requiresAuth: true, role: 'superadmin', title: 'Panel de Gerencia' }
    }
  ],
})

router.beforeEach((to, from, next) => {
  // Update Document Title
  const appTitle = 'Nicole Pastry Arts'
  document.title = to.meta.title ? `${to.meta.title} | ${appTitle}` : appTitle

  // El portal MCP no depende de la sesión ni del rol de la app interna.
  if (to.meta.standalone) {
    next()
    return
  }

  const isAuthenticated = localStorage.getItem('access_token')
  const userInfoStr = localStorage.getItem('user_info')
  let user: any = null

  if (userInfoStr) {
    try {
      user = JSON.parse(userInfoStr)
    } catch (e) {
      console.error('Error parsing user info', e)
    }
  }

  const role = user?.role

  // 1. Check Authentication for protected routes
  if (to.meta.requiresAuth && !isAuthenticated) {
    next({ name: 'login' })
    return
  }

  // 2. Redirect authenticated users away from login page
  if (to.name === 'login' && isAuthenticated) {
    if (role === 'production') next({ name: 'production-summary' })
    else if (role === 'KITCHEN_DISPLAY') next({ name: 'kitchen-display' })
    else if (role === 'RetailManager') next({ name: 'pos-shipments' })
    else if (role === 'OPERATIONS_MANAGER') next({ name: 'operations-report' })
    else if (role === 'SUPPLY_CHAIN_MANAGER') next({ name: 'providers-list' })
    else if (role === 'WAREHOUSE_RECEIVER') next({ name: 'bodega-mes' })
    else if (role === 'COLLABORATOR') next({ name: 'collaboration' })
    else if (role === 'superadmin') next({ name: 'superadmin-dashboard' })
    else next({ name: 'create-order' })
    return
  }

  // 3. Role-Based Access Control logic
  if (isAuthenticated) {
    // Colaboradora (Michela): solo su panel. El panel es solo de ella y de Dirección.
    if (role === 'COLLABORATOR' && to.name !== 'collaboration') {
      next({ name: 'collaboration' })
      return
    }
    if (to.name === 'collaboration' && !['COLLABORATOR', 'admin', 'superadmin'].includes(role)) {
      next('/')
      return
    }

    // Superadmin guard - Priority
    if (role === 'superadmin') {
      if (!to.path.startsWith('/admin') && !to.path.startsWith('/reports') && !to.path.startsWith('/settings')) {
        next({ name: 'superadmin-dashboard' })
        return
      }
      next()
      return
    }

    // Sales Manager user
    if (role === 'SALES_MANAGER' && (!to.path.startsWith('/orders') && !to.path.startsWith('/admin') && !to.path.startsWith('/reports') && !to.path.startsWith('/settings'))) {
      next({ name: 'create-order' })
      return
    }

    // Sales Rep user
    if (role === 'SALES_REP' && (!to.path.startsWith('/orders') && !to.path.startsWith('/reports'))) {
      next({ name: 'create-order' })
      return
    }

    // legacy sales role
    if (role === 'sales' && (to.path.startsWith('/production') || to.path.startsWith('/pos') || to.path.startsWith('/supply-chain'))) {
      next({ name: 'create-order' })
      return
    }

    // Production guard
    if (role === 'production' && !to.path.startsWith('/production')) {
      next({ name: 'production-summary' })
      return
    }

    // Kitchen Display guard — only /production/kitchen
    if (role === 'KITCHEN_DISPLAY' && to.name !== 'kitchen-display') {
      next({ name: 'kitchen-display' })
      return
    }

    // Retail Manager guard
    if (role === 'RetailManager' && !to.path.startsWith('/pos')) {
      next({ name: 'pos-shipments' })
      return
    }

    // Operations Manager guard — reportería + gestión de sucursal (recepción y cierre)
    if (role === 'OPERATIONS_MANAGER' && !to.path.startsWith('/operations') && !to.path.startsWith('/pos')) {
      next({ name: 'operations-report' })
      return
    }

    // Supply Chain Manager guard
    if (role === 'SUPPLY_CHAIN_MANAGER' && !to.path.startsWith('/supply-chain') && !to.path.startsWith('/bodega')) {
      next({ name: 'inventory-summary' })
      return
    }

    // Warehouse Receiver guard — solo recepciones y requerimientos
    // La interfaz /bodega es solo del usuario de bodega.
    // Mismos roles que el back (revisión de Diego, 30/11/2026): bodega y el gerente de bodega, que supervisa.
    if (to.path.startsWith('/bodega') && role !== 'WAREHOUSE_RECEIVER' && role !== 'SUPPLY_CHAIN_MANAGER') {
      next('/')
      return
    }

    // Bodega (bodega@nicole.com.ec): solo su interfaz /bodega. Requerimientos y Recepción salen de su menú (Operaciones, 30/11/2026).
    if (role === 'WAREHOUSE_RECEIVER' && !to.path.startsWith('/bodega')) {
      next({ name: 'bodega-mes' })
      return
    }
  }

  next()
})

export default router
