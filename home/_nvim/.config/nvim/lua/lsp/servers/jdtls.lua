local M = {}

local function glob_one(pattern)
    local matches = vim.fn.glob(pattern, true, true)
    if type(matches) == "table" and #matches > 0 then
        table.sort(matches)
        return matches[#matches]
    end
    return ""
end

local function ensure_dir(path)
    if vim.fn.isdirectory(path) == 0 then
        vim.fn.mkdir(path, "p")
    end
end

local WORKSPACE_ROOT = vim.fn.stdpath("data") .. "/jdtls-workspace/"
ensure_dir(WORKSPACE_ROOT)

function M.setup()
    -- Root and workspace are resolved per client start, not once at nvim startup.
    local root_markers = { "mvnw", "gradlew", "pom.xml", "settings.gradle", "build.gradle.kts" }

    local home = vim.env.HOME or vim.fn.expand("$HOME")
    local mason_path = home .. "/.local/share/nvim/mason"
    local jdtls_package_path = mason_path .. "/packages/jdtls"

    local path_to_config = jdtls_package_path .. "/config_linux"
    local lombok_path = jdtls_package_path .. "/lombok.jar"
    local jar_path = glob_one(jdtls_package_path .. "/plugins/org.eclipse.equinox.launcher_*.jar")

    if jar_path == "" then
        vim.notify("jdtls jar not found under mason packages", vim.log.levels.ERROR)
        return
    end

    local settings = {
        java = {
            eclipse = { downloadSources = true },
            configuration = { updateBuildConfiguration = "automatic" },
            maven = { downloadSources = true },
            gradle = {
                downloadSources = true,
                enabled = true,
                wrapper = { enabled = true },
                offline = { enabled = false },
            },
            import = {
                gradle = { enabled = true }, -- off in single-file mode, see before_init
                maven = { enabled = false },
            },
            implementationsCodeLens = { enabled = true },
            referencesCodeLens = { enabled = true },
            references = { includeDecompiledSources = true },
            format = { enabled = true },
            signatureHelp = { enabled = true },
            completion = {
                importOrder = { "java", "javax", "net", "com", "org" },
            },
            codeGeneration = {
                useBlocks = true,
            },
        },
    }

    local java_cmd = {
        "java",
        "-Declipse.application=org.eclipse.jdt.ls.core.id1",
        "-Dosgi.bundles.defaultStartLevel=4",
        "-Declipse.product=org.eclipse.jdt.ls.core.product",
        "-Dlog.protocol=true",
        "-Dlog.level=ALL",
        "-javaagent:" .. lombok_path,
        "-Xms1g",
        "-Xmx4g",
        "-XX:+UseG1GC",
        "-XX:+UseStringDeduplication",
        "-XX:+TieredCompilation",
        "-XX:TieredStopAtLevel=1",
        "--add-modules=ALL-SYSTEM",
        "--add-opens",
        "java.base/java.util=ALL-UNNAMED",
        "--add-opens",
        "java.base/java.lang=ALL-UNNAMED",
        "-jar",
        jar_path,
        "-configuration",
        path_to_config,
        "-data",
    }

    local function cmd(dispatchers, config)
        local root_dir = config.root_dir or vim.fn.expand("%:p:h")
        local workspace_dir = WORKSPACE_ROOT
            .. vim.fn.fnamemodify(root_dir, ":t")
            .. "-"
            .. string.sub(vim.fn.sha256(root_dir), 1, 8)
        ensure_dir(workspace_dir)
        local full_cmd = vim.list_extend(vim.deepcopy(java_cmd), { workspace_dir })
        return vim.lsp.rpc.start(full_cmd, dispatchers, { cwd = config.cmd_cwd, env = config.cmd_env })
    end

    return {
        filetypes = { "java" },
        cmd = cmd,
        root_markers = root_markers,
        settings = settings,
        before_init = function(_, config)
            config.settings.java.import.gradle.enabled = config.root_dir ~= nil
        end,
        on_attach = function(client, bufnr)
            client.server_capabilities.semanticTokensProvider = nil
            local nmap = require("utils").NMAP
            nmap(bufnr, "<leader>oi", require("jdtls").organize_imports, "[O]ranize [I]mports")
        end,
    }
end

vim.api.nvim_create_user_command("JdtlsClean", function()
    local workspace_root = vim.fn.stdpath("data") .. "/jdtls-workspace/"
    if vim.fn.isdirectory(workspace_root) == 1 then
        os.execute("rm -rf " .. workspace_root .. "*")
        print("All JDT LS workspaces removed from " .. workspace_root)
    else
        print("Workspace root not found.")
    end
end, {})

return M
