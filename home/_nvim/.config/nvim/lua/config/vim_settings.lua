-- UI and Visual Settings
vim.o.termguicolors = true
vim.o.number = true
vim.o.relativenumber = true
vim.o.cursorline = true
vim.o.signcolumn = "yes"
vim.o.list = true
vim.opt.listchars:append("eol:↲")

-- Search Settings
vim.o.hlsearch = true
vim.o.ignorecase = true
vim.o.smartcase = true
vim.o.wildmenu = true

-- Editor Behavior
vim.o.mouse = ""
vim.o.breakindent = true
vim.o.undofile = true
vim.o.updatetime = 100
vim.o.timeoutlen = 300
vim.o.ttimeoutlen = 50
vim.o.completeopt = "menuone,noselect"

-- Indentation and Spacing
vim.o.tabstop = 4
vim.o.softtabstop = 4
vim.o.shiftwidth = 4
vim.o.expandtab = true

-- Folding
vim.o.foldenable = false
vim.o.foldlevel = 1
vim.o.foldlevelstart = 1
vim.o.foldmethod = "indent"
vim.o.foldnestmax = 12
vim.o.foldminlines = 12

-- Clipboard
vim.o.clipboard = "unnamedplus"
-- WSL: no custom g:clipboard on purpose. nix/modules/home.nix installs
-- wl-clipboard and links WSLg's wayland-0 socket into XDG_RUNTIME_DIR, so the
-- built-in provider uses wl-copy/wl-paste. The old clip.exe/powershell.exe
-- provider started PowerShell on every paste, which made `p` lag. If the WSL
-- clipboard breaks, check `:checkhealth provider` and that tmpfiles rule first.

-- Key Mappings
vim.keymap.set("n", "<Esc>", "<cmd>nohlsearch<CR>")

vim.cmd([[ let g:netrw_bufsettings = 'noma nomod nu nobl nowrap ro rnu' ]])
