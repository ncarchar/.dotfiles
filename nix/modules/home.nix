{ pkgs, packages, homeDirectory, stateVersion, username }: {
  nix.package = pkgs.nix;
  nix.settings.experimental-features = [ "nix-command" "flakes" ];

  home.username = username;
  home.homeDirectory = homeDirectory;
  news.display = "silent";

  home.stateVersion = stateVersion;

  home.packages = packages.core ++ packages.dev ++ packages.cov;

  programs.neovim = {
    enable = true;
    defaultEditor = true;
  };
  xdg.configFile."nvim/init.lua" = {
    source = ../../home/_nvim/.config/nvim/init.lua;
    force = true;
  };


  programs.starship = {
    enable = true;
  };

  systemd.user.tmpfiles.rules = [
    # WSLg's socket is missing from XDG_RUNTIME_DIR under systemd, which breaks wl-copy.
    "L %t/wayland-0 - - - - /mnt/wslg/runtime-dir/wayland-0"
    # The pi sandbox skips allowWrite paths that don't exist, so pnpm's lock dirs must.
    "d %t/pnpm-store-operation-locks-1000 0700 - - -"
    "d %t/pnpm-dir-locks-1000 0700 - - -"
  ];

  programs.home-manager.enable = true;
  home.shell.enableBashIntegration = true;
}
