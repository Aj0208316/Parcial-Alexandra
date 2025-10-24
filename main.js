// app.js - Vanilla JS para consumir FakeStore API y manejar carrito + auth
const API = "https://fakestoreapi.com";

const productsGrid = document.getElementById("productsGrid");
const categorySelect = document.getElementById("categorySelect");
const searchInput = document.getElementById("searchInput");
const cartCountEl = document.getElementById("cartCount");
const cartBadge = document.getElementById("cartBadge");
const sortSelect = document.getElementById("sortSelect");
const welcomeMsg = document.getElementById("welcomeMsg");
const logoutBtn = document.getElementById("logoutBtn");
const cartModal = document.getElementById("cartModal");
const cartItemsEl = document.getElementById("cartItems");
const cartTotalEl = document.getElementById("cartTotal");
const cartBtn = document.getElementById("cartBtn");
const checkoutBtn = document.getElementById("checkoutBtn");
const clearCartBtn = document.getElementById("clearCartBtn");

const productModal = document.getElementById("productModal");
const productDetail = document.getElementById("productDetail");

const loginBtn = document.getElementById("loginBtn");
const authModal = document.getElementById("authModal");
const showLogin = document.getElementById("showLogin");
const showRegister = document.getElementById("showRegister");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const loginMsg = document.getElementById("loginMsg");
const regMsg = document.getElementById("regMsg");

const toast = document.getElementById("toast");
const loader = document.getElementById('loader');

// --- Modal management with focus trap for accessibility ---
let _lastFocused = null;
const _modalKeydown = new WeakMap();

function trapFocus(modal){
  if(!modal) return;
  const focusable = Array.from(modal.querySelectorAll('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'));
  if(!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length-1];
  first.focus();
  function kd(e){
    if(e.key === 'Escape') { closeModal(modal); }
    if(e.key === 'Tab'){
      if(e.shiftKey){ if(document.activeElement === first){ e.preventDefault(); last.focus(); } }
      else { if(document.activeElement === last){ e.preventDefault(); first.focus(); } }
    }
  }
  document.addEventListener('keydown', kd);
  _modalKeydown.set(modal, kd);
}

function releaseFocus(modal){
  if(!modal) return;
  const kd = _modalKeydown.get(modal);
  if(kd) document.removeEventListener('keydown', kd);
  _modalKeydown.delete(modal);
}

function openModal(modal, opts){
  if(!modal) return;
  _lastFocused = document.activeElement;
  // hide main content from AT while modal open
  try{ document.querySelector('main')?.setAttribute('aria-hidden','true'); }catch(e){}
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden','false');
  const content = modal.querySelector('.modal-content');
  if(content){
    if(opts === 'slide-right'){ content.style.transform = 'translateX(20px)'; content.style.opacity = '0'; setTimeout(()=>{ content.style.transform='translateX(0)'; content.style.opacity='1'; }, 20); }
    else { content.style.transform='scale(.98)'; content.style.opacity='0'; setTimeout(()=>{ content.style.transform='scale(1)'; content.style.opacity='1'; }, 20); }
  }
  trapFocus(modal);
}

function closeModal(modal){
  if(!modal) return;
  modal.classList.add('hidden');
  try{ document.querySelector('main')?.setAttribute('aria-hidden','false'); }catch(e){}
  try{ modal.setAttribute('aria-hidden','true'); }catch(e){}
  releaseFocus(modal);
  try{ if(_lastFocused) _lastFocused.focus(); }catch(e){}
}

// Enhanced toast with animation and show class
function showToast(msg, time=2000){
  if(!toast) return;
  // update accessible attributes so screen readers announce toast
  toast.textContent = msg;
  toast.setAttribute('aria-hidden', 'false');
  // ensure aria-live will read it
  toast.classList.add('show');
  toast.classList.remove('hidden');
  // after showing, mark aria-hidden again when hidden
  setTimeout(()=>{
    toast.classList.remove('show');
    setTimeout(()=>{
      toast.classList.add('hidden');
      toast.setAttribute('aria-hidden', 'true');
    }, 300);
  }, time);
}

// --- Estado local (guardado en localStorage) ---
let PRODUCTS = []; // cache
let CART = loadCart();
let AUTH = loadAuth(); // { token, username, userId? }

// inicializar UI
updateCartUI();
fetchInitial();
updateAuthUI(); // reflect auth state on load

async function fetchInitial(){
  try{
    // show skeleton/grid loader
    const grid = document.getElementById('productsGrid');
    if(grid){
      grid.innerHTML = '';
  const sk = document.createElement('div'); sk.className = 'skeleton-grid';
  // accessibility: announce loading state to assistive tech
  sk.setAttribute('role', 'status');
  sk.setAttribute('aria-busy', 'true');
      // determine count based on container width and min card width (~240px)
      const containerWidth = Math.max(document.documentElement.clientWidth, window.innerWidth || 0);
      const cols = Math.max(1, Math.floor(containerWidth / 260));
      const count = cols * 2; // show two rows of placeholders
      for(let i=0;i<count;i++){
        const c = document.createElement('div'); c.className='skeleton-card';
        c.innerHTML = '<div class="skeleton-img"></div><div class="skeleton-rect" style="width:60%"></div><div class="skeleton-rect" style="width:40%"></div>';
        sk.appendChild(c);
      }
      grid.appendChild(sk);
    }
    if(loader) loader.classList.remove('hidden');
    await loadCategories();
    await loadProducts();
    // render real products
    renderProducts(PRODUCTS);
    // remove/disable skeleton ARIA state so screen readers know loading finished
    try{
      const existingSk = document.querySelector('.skeleton-grid');
      if(existingSk){
        existingSk.setAttribute('aria-busy','false');
        existingSk.parentNode && existingSk.parentNode.removeChild(existingSk);
      }
    }catch(e){}
    if(loader) loader.classList.add('hidden');
  }catch(e){
    console.error(e);
    showToast("Error cargando la tienda");
  }
}

async function loadProducts(){
  const res = await fetch(`${API}/products`);
  const raw = await res.json();
  // translate each product title/description/category before caching
  PRODUCTS = await Promise.all(raw.map(async p => {
    const tTitle = await traducirTextoSeguro(p.title);
    const tDesc = await traducirTextoSeguro(p.description);
    const tCat = await traducirTextoSeguro(p.category, true);
    return Object.assign({}, p, { title_es: tTitle, description_es: tDesc, category_es: tCat });
  }));
}
async function loadCategories(){
  const res = await fetch(`${API}/products/categories`);
  const cats = await res.json();
  // translate categories (try local first)
  const catsTr = await Promise.all(cats.map(c => traducirTextoSeguro(c, true)));
  // render in select using translated labels but keep original value for filtering
  categorySelect.innerHTML = `<option value="">Todas</option>${cats.map((c,i)=>`<option value="${c}">${escapeHtml(catsTr[i])}</option>`).join("")}`;
}

/* =====================
   Traducción: opción local (diccionario) y opción remota (MyMemory)
   - traducirTexto(texto, isCategory=false): intenta diccionario local y si no existe, opcionalmente llama a MyMemory
   - traducirTextoSeguro: wrapper con timeout y fallback al texto original
   ===================== */

// Diccionario local básico (puedes ampliar)
const DICCIONARIO = {
  // keywords comunes
  "shirt": "camisa",
  "t-shirt": "camiseta",
  "men's clothing": "ropa de hombre",
  "women's clothing": "ropa de mujer",
  "jewelery": "joyería",
  "electronics": "electrónica",
  "bag": "bolso",
  "shoes": "zapatos",
  "sneakers": "zapatillas",
  "cotton": "algodón",
  "leather": "cuero",
  "watch": "reloj",
  "headphones": "auriculares",
  "phone": "teléfono",
  "laptop": "portátil",
  "bag": "bolso",
  "jacket": "chaqueta",
  "dress": "vestido",
  "coat": "abrigo",
  "shirt": "camisa",
  "t-shirt": "camiseta",
  "sweater": "suéter",
  "jeans": "vaqueros",
  "socks": "calcetines",
  "watch": "reloj",
  "ring": "anillo",
  "necklace": "collar",
  "bag": "bolso",
  "shoes": "zapatos",
  "sneakers": "zapatillas",
  "sandals": "sandalias",
  "wallet": "cartera",
  "camera": "cámara",
  "glass": "gafas",
  "headset": "auricular",
  "keyboard": "teclado",
  "mouse": "ratón",
  "charger": "cargador",
  "battery": "batería",
};

function desdeDiccionario(text){
  if(!text) return null;
  const low = text.toLowerCase();
  // direct match
  if(DICCIONARIO[low]) return DICCIONARIO[low];
  // try to find any keyword inside text
  for(const k in DICCIONARIO){ if(low.includes(k)) return DICCIONARIO[k]; }
  return null;
}

// traducirTexto: intenta diccionario y opcionalmente la API MyMemory
async function traducirTexto(text, isCategory=false){
  if(!text) return text;
  // primero diccionario local
  const dic = desdeDiccionario(text);
  if(dic) return dic;
  // si es categoría, algunos valores pueden ser cortos; lowercase
  // Llamada remota a MyMemory (opcional)
  try{
    const encoded = encodeURIComponent(text);
    const url = `https://api.mymemory.translated.net/get?q=${encoded}&langpair=en|es`;
    const controller = new AbortController();
    const timeout = setTimeout(()=> controller.abort(), 2500); // 2.5s timeout
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if(!res.ok) return text;
    const js = await res.json();
    if(js && js.responseData && js.responseData.translatedText) return js.responseData.translatedText;
  }catch(e){ /* ignore and fallback */ }
  // fallback: return original
  return text;
}

// Wrapper with safety: if translation fails or tarda, retorna original
async function traducirTextoSeguro(text, isCategory=false){
  try{
    // try fast local resolution first
    const local = desdeDiccionario(text);
    if(local) return local;
    // attempt remote but guard total time (3s)
    const p = traducirTexto(text, isCategory);
    const timeout = new Promise((res)=> setTimeout(()=> res(text), 3000));
    return await Promise.race([p, timeout]);
  }catch(e){ return text; }
}

// helpers
function capitalize(s){ return s.charAt(0).toUpperCase()+s.slice(1); }

// render
function renderProducts(list){
  productsGrid.innerHTML = "";
  if(!list.length){
    productsGrid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:28px">No se encontraron productos</div>`;
    return;
  }
  list.forEach(p=>{
    const card = document.createElement("div");
    card.className = "card";
    // prefer translated fields if available
    const title = p.title_es || p.title;
    const desc = p.description_es || p.description;
    const cat = p.category_es || p.category;
    const rating = (p.rating && p.rating.rate)? p.rating.rate : null;
    const reviews = (p.rating && p.rating.count)? p.rating.count : 0;
    card.innerHTML = `
      <img src="${p.image}" alt="${escapeHtml(title)}" />
      <h5>${escapeHtml(title)}</h5>
      <div class="price">$${Number(p.price).toFixed(2)}</div>
      <div style="color:var(--muted);font-size:13px">${escapeHtml(cat)} ${rating? '· ⭐ '+rating+' ('+reviews+')':''}</div>
      <div class="actions">
        <button data-id="${p.id}" class="viewBtn">Ver detalle</button>
        <button data-id="${p.id}" class="addBtn">Agregar al carrito</button>
      </div>
    `;
    productsGrid.appendChild(card);
  });
  // attach events
  document.querySelectorAll(".viewBtn").forEach(b => b.addEventListener("click", e => viewProduct(e.target.dataset.id)));
  document.querySelectorAll(".addBtn").forEach(b => b.addEventListener("click", e => addToCart(Number(e.target.dataset.id), 1)));
}

// product detail
async function viewProduct(id){
  try{
    const res = await fetch(`${API}/products/${id}`);
    const p = await res.json();
    // use translated fields if present
    const title = p.title_es || p.title;
    const desc = p.description_es || p.description;
    const cat = p.category_es || p.category;
    const rating = (p.rating && p.rating.rate)? p.rating.rate : null;
    const reviews = (p.rating && p.rating.count)? p.rating.count : 0;
    productDetail.innerHTML = `
      <div style="display:flex;gap:16px;flex-wrap:wrap">
  <img src="${p.image}" alt="${escapeHtml(title)}" style="max-width:220px;max-height:260px;object-fit:contain" />
        <div style="flex:1">
          <h3>${escapeHtml(title)}</h3>
          <div class="price">Precio: $${Number(p.price).toFixed(2)}</div>
          <div style="color:var(--muted);margin-bottom:8px">${escapeHtml(cat)} ${rating? '· ⭐ '+rating+' ('+reviews+' reseñas)':''}</div>
          <p>${escapeHtml(desc)}</p>
          <div style="margin-top:8px;display:flex;gap:8px;align-items:center">
            <label for="detailQty">Cantidad:</label>
            <input id="detailQty" type="number" value="1" min="1" style="width:80px;padding:6px" />
            <button id="detailAdd" class="btn-primary">Agregar al carrito</button>
          </div>
        </div>
      </div>
    `;
  openModal(productModal);
    document.getElementById("detailAdd").addEventListener("click", ()=>{
      const q = Math.max(1, Number(document.getElementById("detailQty").value || 1));
      addToCart(p.id, q);
  closeModal(productModal);
    });
  }catch(e){
    console.error(e);
    showToast("No se pudo cargar el producto");
  }
}

// cart functions
function loadCart(){
  try{
    return JSON.parse(localStorage.getItem("cart_v1")) || { items: [] };
  }catch{ return { items: [] }; }
}
function saveCart(){
  localStorage.setItem("cart_v1", JSON.stringify(CART));
}
function updateCartUI(){
  const count = CART.items.reduce((s,i)=>s+i.quantity,0);
  cartCountEl.textContent = count;
}

// add to cart (única implementación, no recursión)
function addToCart(productId, quantity=1){
  const id = Number(productId);
  const product = PRODUCTS.find(p=>p.id===id);
  if(!product){ showToast('Producto no encontrado'); return; }
  // ensure quantity is a positive integer
  const q = Math.max(1, Math.floor(Number(quantity) || 1));
  // find existing item
  const existing = CART.items.find(i => i.productId === id);
  if(existing){
    existing.quantity = existing.quantity + q;
  } else {
    CART.items.push({ productId: id, quantity: q });
  }
  // persist and update UI
  saveCart();
  updateCartUI();
  // visual feedback: animate card if visible and flash badge
  try{
    const cardBtn = document.querySelector(`.card button.addBtn[data-id="${id}"]`);
    const card = cardBtn?.closest('.card');
    if(card) animateAdd(card);
  }catch(e){}
  try{ flashBadge(); }catch(e){}
  showToast('Producto agregado al carrito 🛒', 2000);
}

// open cart
cartBtn.addEventListener("click", ()=> {
  renderCartItems();
  openModal(cartModal, 'slide-right');
});
document.getElementById("closeCartModal").addEventListener("click", ()=> closeModal(cartModal));
document.getElementById("closeProductModal").addEventListener("click", ()=> closeModal(productModal));

// render cart items
function renderCartItems(){
  if(!CART.items.length){
    cartItemsEl.innerHTML = `<div>Carrito vacío</div>`;
    cartTotalEl.textContent = "0.00";
    return;
  }
  cartItemsEl.innerHTML = "";
  let total = 0;
  CART.items.forEach(entry=>{
    const prod = PRODUCTS.find(p=>p.id===entry.productId) || { title:`#${entry.productId}`, price:0, image:"" };
    const subtotal = prod.price * entry.quantity;
    total += subtotal;
  const div = document.createElement("div");
    div.className = "cart-row";
    div.style.display="flex";
    div.style.gap="8px";
    div.style.alignItems="center";
    div.style.marginBottom="8px";
    const title = prod.title_es || prod.title;
    div.innerHTML = `
  <img src="${prod.image}" style="width:56px;height:56px;object-fit:contain" alt="${escapeHtml(title)}" />
      <div style="flex:1">
        <div style="font-size:14px">${escapeHtml(title)}</div>
        <div>$${Number(prod.price).toFixed(2)}</div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:6px">
          <button class="qtyMinus" data-id="${entry.productId}">−</button>
          <input type="number" min="1" value="${entry.quantity}" data-id="${entry.productId}" style="width:60px" class="qtyInput" />
          <button class="qtyPlus" data-id="${entry.productId}">+</button>
          <div style="margin-left:8px">Subtotal: $${Number(subtotal).toFixed(2)}</div>
        </div>
      </div>
  <button data-id="${entry.productId}" class="removeBtn">Eliminar</button>
    `;
    cartItemsEl.appendChild(div);
  });
  cartTotalEl.textContent = Number(total).toFixed(2);

  // events
  document.querySelectorAll(".removeBtn").forEach(b => b.addEventListener("click", e=>{
    const id = Number(e.target.dataset.id);
    // confirm delete
    const ok = confirm('¿Eliminar este producto del carrito?');
    if(!ok) return;
    CART.items = CART.items.filter(it => it.productId !== id);
    saveCart();
    renderCartItems();
    updateCartUI();
  }));
  document.querySelectorAll(".qtyInput").forEach(inp => inp.addEventListener("change", e=>{
    const id = Number(e.target.dataset.id);
    const q = Math.max(1, Number(e.target.value || 1));
    const it = CART.items.find(x=>x.productId===id);
    if(it){ it.quantity = q; saveCart(); renderCartItems(); updateCartUI(); }
  }));
  // +/- buttons
  document.querySelectorAll('.qtyPlus').forEach(b=> b.addEventListener('click', e=>{
    const id = Number(e.target.dataset.id);
    const it = CART.items.find(x=>x.productId===id);
    if(it){ it.quantity += 1; saveCart(); renderCartItems(); updateCartUI(); }
  }));
  document.querySelectorAll('.qtyMinus').forEach(b=> b.addEventListener('click', e=>{
    const id = Number(e.target.dataset.id);
    const it = CART.items.find(x=>x.productId===id);
    if(it){ it.quantity = Math.max(1, it.quantity-1); saveCart(); renderCartItems(); updateCartUI(); }
  }));
}

clearCartBtn.addEventListener("click", ()=>{
  CART.items = [];
  saveCart();
  renderCartItems();
  updateCartUI();
  showToast("Carrito vaciado");
});

// Checkout (simulado)
checkoutBtn.addEventListener("click", async ()=>{
  if(!CART.items.length){ showToast("Carrito vacío"); return; }
  // require login to associate userId; if not logged, proceed as guest and create cart with userId=null
  let userId = AUTH.userId || null;
  if(!userId){
    // ask user to login or proceed as guest; we'll proceed as guest but allow linking later
    const ok = confirm("No has iniciado sesión. ¿Deseas finalizar compra como invitado?");
    if(!ok) return;
  }
  // build payload
  const payload = {
    userId: userId || 0, // api expects a number
    date: new Date().toISOString().slice(0,10),
    products: CART.items.map(it => ({ productId: it.productId, quantity: it.quantity }))
  };
  try{
    const res = await fetch(`${API}/carts`, {
      method: "POST",
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(payload)
    });
    const data = await res.json();
  // clear local cart (policy: remove)
  CART.items = [];
  saveCart();
  updateCartUI();
  renderCartItems();
  // show cart id if returned
  if(data && data.id){
    const el = document.getElementById('purchaseResult');
    if(el) el.textContent = `Compra realizada 🎉 - ID: ${data.id}`;
    showToast(`Compra realizada 🎉 (ID: ${data.id})`, 4500);
  } else showToast(`Compra realizada 🎉`, 3500);
  // bounce feedback on checkout button
  try{ checkoutBtn.animate([{ transform:'scale(1)' },{ transform:'scale(1.06)' },{ transform:'scale(1)'}], { duration:420 }); }catch(e){}
  closeModal(cartModal);
  // append to purchase history stored locally
  try{
    const history = JSON.parse(localStorage.getItem('purchase_history_v1')||'[]');
    history.unshift({ id: data?.id || null, date: new Date().toISOString(), items: payload.products });
    localStorage.setItem('purchase_history_v1', JSON.stringify(history));
  }catch(e){}
  }catch(e){
    console.error(e);
    showToast("Error al finalizar compra");
  }
});

// AUTH: register / login
loginBtn.addEventListener("click", ()=> openModal(authModal));
document.getElementById("closeAuthModal").addEventListener("click", ()=> closeModal(authModal));
showLogin.addEventListener("click", ()=> { loginForm.classList.remove("hidden"); registerForm.classList.add("hidden"); });
showRegister.addEventListener("click", ()=> { registerForm.classList.remove("hidden"); loginForm.classList.add("hidden"); });

// register
document.getElementById("doRegister").addEventListener("click", async ()=>{
  const username = document.getElementById("regUsername").value.trim();
  const password = document.getElementById("regPassword").value.trim();
  const email = document.getElementById("regEmail").value.trim();
  const firstname = document.getElementById("regFirst").value.trim();
  const lastname = document.getElementById("regLast").value.trim();
  // Validaciones: email formato y password >=6
  if(!username || !password) { regMsg.textContent = "username y password obligatorios"; return; }
  if(password.length < 6) { regMsg.textContent = "La contraseña debe tener al menos 6 caracteres"; return; }
  if(email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { regMsg.textContent = "Email inválido"; return; }
  const body = {
    email: email || `${username}@example.com`,
    username,
    password,
    name: { firstname: firstname || "N/A", lastname: lastname || "" },
    address: { city: "", street: "", number: 0, zipcode: "" },
    phone: ""
  };
  try{
    const res = await fetch(`${API}/users`, {
      method: "POST",
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(body)
    });
    const data = await res.json();
    // API returns the created user with id (simulated). Save locally a mapping so we can find userId later.
    // store minimal user info in localStorage under 'local_users' to find by username
    const localUsers = JSON.parse(localStorage.getItem("local_users_v1")||"{}");
    localUsers[username] = data.id || null;
    localStorage.setItem("local_users_v1", JSON.stringify(localUsers));
  regMsg.textContent = "Registrado. Ahora puedes iniciar sesión.";
  regMsg.style.color = 'green';
  showToast("Usuario registrado (simulado)");
  setTimeout(()=> regMsg.style.color = '', 2500);
  }catch(e){
    console.error(e);
    regMsg.textContent = "Error en registro";
  }
});

// login
document.getElementById("doLogin").addEventListener("click", async ()=>{
  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value.trim();
  if(!username || !password){ loginMsg.textContent = "username y password obligatorios"; return; }
  if(password.length < 6){ loginMsg.textContent = "La contraseña debe tener al menos 6 caracteres"; return; }
  try{
    const res = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ username, password })
    });
    if(!res.ok){ loginMsg.textContent = "Credenciales inválidas"; return; }
    const data = await res.json(); // contains token
    AUTH = { token: data.token, username };
    // try to find userId from local_users or from GET /users
    const localUsers = JSON.parse(localStorage.getItem("local_users_v1")||"{}");
    if(localUsers[username]) AUTH.userId = localUsers[username];
    else {
      // attempt to search users list (fake API may not have the user)
      try{
        const usersRes = await fetch(`${API}/users`);
        const users = await usersRes.json();
        const found = users.find(u => u.username === username);
        if(found) AUTH.userId = found.id;
      }catch(e){ /* ignore */ }
    }
  localStorage.setItem("auth_v1", JSON.stringify(AUTH));
  loginMsg.textContent = "Inicio correcto";
  loginMsg.style.color = 'green';
  showToast("Has iniciado sesión");
  closeModal(authModal);
  updateAuthUI();
  setTimeout(()=> loginMsg.style.color = '', 1200);
  // after login, try to merge guest cart
  await mergeCartAfterLogin();
  // load profile if available
  try{ if(AUTH && AUTH.userId) loadProfile(AUTH.userId); }catch(e){}
  }catch(e){
    console.error(e);
    loginMsg.textContent = "Error al iniciar sesión";
  }
});

// merge guest cart -> create POST /carts for user if local cart exists
async function mergeCartAfterLogin(){
  if(!AUTH || !AUTH.username) return;
  if(!CART.items.length) return;
  // determine userId (if missing, set to 0)
  const uid = AUTH.userId || 0;
  const payload = {
    userId: uid,
    date: new Date().toISOString().slice(0,10),
    products: CART.items.map(it => ({ productId: it.productId, quantity: it.quantity }))
  };
  try{
    const res = await fetch(`${API}/carts`, {
      method: "POST",
      headers: {'Content-Type':'application/json','Authorization': `Bearer ${AUTH.token}`},
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    // Option: clear local cart (we'll clear)
    CART.items = [];
    saveCart();
    updateCartUI();
    showToast("Carrito sincronizado con tu cuenta");
  }catch(e){
    console.error(e);
    showToast("Error al sincronizar carrito");
  }
}

// PROFILE & HISTORY
async function loadProfile(userId){
  try{
    const res = await fetch(`${API}/users/${userId}`);
    if(!res.ok) return;
    const u = await res.json();
    const el = document.getElementById('profileContent');
    if(el){
      el.innerHTML = `<div><strong>${escapeHtml(u.username)}</strong></div>
        <div>${escapeHtml(u.name?.firstname||'')} ${escapeHtml(u.name?.lastname||'')}</div>
        <div>${escapeHtml(u.email||'')}</div>
        <div>${escapeHtml(u.phone||'')}</div>`;
    }
    // show greeting in nav
    if(welcomeMsg) welcomeMsg.textContent = `Hola, ${u.name?.firstname || u.username} 👋`;
  }catch(e){ console.error(e); }
}

function showHistoryLocal(){
  const h = JSON.parse(localStorage.getItem('purchase_history_v1')||'[]');
  const el = document.getElementById('historyContent');
  if(!el) return;
  if(!h.length) { el.innerHTML = '<div>No hay compras recientes.</div>'; return; }
  el.innerHTML = h.map(entry=> `<div style="padding:8px;border-bottom:1px solid #eee"><strong>ID:</strong> ${entry.id||'—'} <br/><small>${entry.date}</small><div>${entry.items.map(it=>`<div>Producto ID:${it.productId} x ${it.quantity}</div>`).join('')}</div>`).join('');
}

document.getElementById('profileBtn')?.addEventListener('click', ()=>{
  document.getElementById('profileModal').classList.remove('hidden');
  if(AUTH && AUTH.userId) loadProfile(AUTH.userId);
});
document.getElementById('closeProfileModal')?.addEventListener('click', ()=> document.getElementById('profileModal').classList.add('hidden'));

document.getElementById('historyBtn')?.addEventListener('click', ()=>{
  document.getElementById('historyModal').classList.remove('hidden');
  showHistoryLocal();
});
document.getElementById('closeHistoryModal')?.addEventListener('click', ()=> document.getElementById('historyModal').classList.add('hidden'));

/* --------------------
   Admin panel (CRUD) - simulado y protegido por rol 'admin'
   -------------------- */
const adminModal = document.getElementById('adminModal');
const adminList = document.getElementById('adminList');
const adminMsg = document.getElementById('adminMsg');
const adminForm = document.getElementById('adminForm');
let _editingProductId = null;

function isAdmin(){
  // Simulación: si username incluye 'admin' o AUTH.role==='admin'
  return AUTH && (AUTH.username && AUTH.username.toLowerCase().includes('admin')) || (AUTH.role === 'admin');
}

document.getElementById('adminNew')?.addEventListener('click', ()=>{
  _editingProductId = null;
  adminForm.classList.remove('hidden');
  document.getElementById('adminFormTitle').textContent = 'Crear producto';
});

document.getElementById('admCancel')?.addEventListener('click', ()=>{ adminForm.classList.add('hidden'); });

document.getElementById('admSave')?.addEventListener('click', async ()=>{
  const saveBtn = document.getElementById('admSave');
  const msgEl = document.getElementById('admFormMsg');
  const title = document.getElementById('admTitle').value.trim();
  const price = Number(document.getElementById('admPrice').value||0);
  const category = document.getElementById('admCategory').value.trim();
  const image = document.getElementById('admImage').value.trim();
  const description = document.getElementById('admDesc').value.trim();
  // validations
  if(!title){ msgEl.style.display='block'; msgEl.textContent = 'El título es obligatorio.'; return; }
  if(!price || price <= 0){ msgEl.style.display='block'; msgEl.textContent = 'El precio debe ser mayor que 0.'; return; }
  if(!category){ msgEl.style.display='block'; msgEl.textContent = 'La categoría es obligatoria.'; return; }
  // simple image URL check (optional)
  if(image && !/^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)$/i.test(image)){
    msgEl.style.display='block'; msgEl.textContent = 'La URL de la imagen parece inválida (debe terminar en jpg/png/gif).'; return;
  }
  msgEl.style.display='none';
  saveBtn.disabled = true;
  const body = { title, price, description, image, category };
  try{
    const headers = {'Content-Type':'application/json'};
    if(AUTH && AUTH.token) headers['Authorization'] = `Bearer ${AUTH.token}`;
    let res;
    if(_editingProductId){
      res = await fetch(`${API}/products/${_editingProductId}`, { method:'PUT', headers, body: JSON.stringify(body) });
    } else {
      res = await fetch(`${API}/products`, { method:'POST', headers, body: JSON.stringify(body) });
    }
    const data = await res.json();
    adminMsg.textContent = _editingProductId ? 'Producto actualizado' : 'Producto creado';
    adminForm.classList.add('hidden');
    // refresh list and product cache
    await loadProducts();
    listAdminProducts();
  }catch(e){ adminMsg.textContent = 'Error en operación'; console.error(e); }
  saveBtn.disabled = false;
});

async function listAdminProducts(){
  if(!isAdmin()){ adminMsg.textContent = 'Acceso denegado: necesita rol admin'; return; }
  adminMsg.textContent = 'Cargando...';
  try{
    const res = await fetch(`${API}/products`);
    const items = await res.json();
  adminList.innerHTML = items.map(it=>`<div style="display:flex;gap:8px;align-items:center;border-bottom:1px solid #eee;padding:8px"><img src="${it.image}" alt="Imagen de ${escapeHtml(it.title)}" style="width:48px;height:48px;object-fit:contain"/><div style="flex:1">${escapeHtml(it.title)}<div style="font-size:12px;color:var(--muted)">ID: ${it.id} · $${it.price}</div></div><div><button data-id="${it.id}" class="adminEdit btn-ghost">Editar</button><button data-id="${it.id}" class="adminDel btn-ghost">Eliminar</button></div></div>`).join('');
    adminMsg.textContent = '';
    // wire buttons
    adminList.querySelectorAll('.adminEdit').forEach(b=> b.addEventListener('click', async e=>{
      const id = Number(e.target.dataset.id);
      const res = await fetch(`${API}/products/${id}`);
      const it = await res.json();
      _editingProductId = id;
      adminForm.classList.remove('hidden');
      document.getElementById('adminFormTitle').textContent = 'Editar producto';
      document.getElementById('admTitle').value = it.title||'';
      document.getElementById('admPrice').value = it.price||0;
      document.getElementById('admCategory').value = it.category||'';
      document.getElementById('admImage').value = it.image||'';
      document.getElementById('admDesc').value = it.description||'';
    }));
    adminList.querySelectorAll('.adminDel').forEach(b=> b.addEventListener('click', async e=>{
      const id = Number(e.target.dataset.id);
      const ok = confirm('¿Eliminar producto permanentemente?'); if(!ok) return;
      try{
        const headers = {};
        if(AUTH && AUTH.token) headers['Authorization'] = `Bearer ${AUTH.token}`;
        await fetch(`${API}/products/${id}`, { method:'DELETE', headers });
        adminMsg.textContent = 'Producto eliminado';
        await loadProducts(); listAdminProducts();
      }catch(er){ adminMsg.textContent = 'Error al eliminar'; }
    }));
  }catch(e){ adminMsg.textContent = 'Error cargando productos'; }
}

document.getElementById('adminRefresh')?.addEventListener('click', ()=> listAdminProducts());

document.getElementById('closeAdminModal')?.addEventListener('click', ()=> closeModal(adminModal));

// Open admin only if admin
document.getElementById('adminNew')?.addEventListener('click', ()=>{
  if(!isAdmin()){ adminMsg.textContent = 'Acceso denegado: admin requerido'; return; }
});

// Expose opening admin via console or a reserved username
function openAdminIfAllowed(){ if(isAdmin()) openModal(adminModal); else adminMsg.textContent = 'Panel admin: acceso restringido'; }

// example: open admin if current user is admin
if(isAdmin()){ /* no auto-open */ }

function loadAuth(){
  try{
    return JSON.parse(localStorage.getItem("auth_v1")) || {};
  }catch{return {};}
}

// utility: escape simple html
function escapeHtml(s){
  if(!s) return "";
  return s.replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]; });
}

// events: filtering & search
categorySelect.addEventListener("change", async ()=>{
  const cat = categorySelect.value;
  if(!cat) { renderProducts(PRODUCTS); return; }
  try{
    const res = await fetch(`${API}/products/category/${encodeURIComponent(cat)}`);
    const list = await res.json();
    renderProducts(list);
  }catch(e){ console.error(e); showToast("Error filtrando"); }
});
searchInput.addEventListener("input", ()=>{
  const q = searchInput.value.trim().toLowerCase();
  const filtered = PRODUCTS.filter(p => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
  renderProducts(filtered);
});

/* =====================
   Nuevas utilidades UI
   - Animaciones, badge, auth UI y filtros combinados
   ===================== */

// animación al agregar
function animateAdd(element){
  if(!element) return;
  try{ element.animate([{ transform: 'translateY(0) scale(1)' },{ transform: 'translateY(-6px) scale(1.02)' },{ transform: 'translateY(0) scale(1)' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' }); }catch(e){}
}

// flash badge
function flashBadge(){
  if(!cartBadge) return;
  try{ cartBadge.animate([{ transform: 'scale(1)' },{ transform: 'scale(1.25)' },{ transform: 'scale(1)' }], { duration: 300 }); }catch(e){}
}

// updateCartUI (mantener compatibilidad)
function updateCartUI(){
  const count = CART.items.reduce((s,i)=>s+i.quantity,0);
  cartCountEl.textContent = count;
  if(cartBadge) cartBadge.textContent = count;
}

// Nota: addToCart implementada arriba sin wrappers para evitar recursión.

// Auth UI
function updateAuthUI(){
  if(AUTH && AUTH.username){
    if(welcomeMsg) welcomeMsg.textContent = `Bienvenido, ${AUTH.username} 👋`;
    if(logoutBtn) logoutBtn.style.display = 'inline-block';
    if(loginBtn) loginBtn.style.display = 'none';
  } else {
    if(welcomeMsg) welcomeMsg.textContent = '';
    if(logoutBtn) logoutBtn.style.display = 'none';
    if(loginBtn) loginBtn.style.display = 'inline-block';
  }
}

if(logoutBtn) logoutBtn.addEventListener('click', ()=>{
  localStorage.removeItem('auth_v1');
  AUTH = {};
  updateAuthUI();
  showToast('Has cerrado sesión');
});

// filtros combinados y orden
function applyFiltersAndSort(){
  let list = PRODUCTS.slice();
  const cat = categorySelect.value;
  const q = searchInput.value.trim().toLowerCase();
  if(cat) list = list.filter(p=>p.category===cat);
  if(q) list = list.filter(p=>p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
  const sort = sortSelect?.value;
  if(sort){
    const [key, dir] = sort.split('-');
    list.sort((a,b)=>{
      let va = key==='price'? a.price : a.title.toLowerCase();
      let vb = key==='price'? b.price : b.title.toLowerCase();
      if(va < vb) return dir==='asc'? -1:1;
      if(va > vb) return dir==='asc'? 1:-1;
      return 0;
    });
  }
  renderProducts(list);
  if(!list.length) showToast('Sin resultados');
}

categorySelect.addEventListener('change', applyFiltersAndSort);
searchInput.addEventListener('input', applyFiltersAndSort);
if(sortSelect) sortSelect.addEventListener('change', applyFiltersAndSort);

// small helpers for UI closing
document.addEventListener("click", e=>{
  if(e.target.classList.contains("modal")) {
    e.target.classList.add("hidden");
  }
});
