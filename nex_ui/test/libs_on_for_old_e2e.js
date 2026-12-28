/* 仅回归用（不交付）：让老 e2e 启动时左栏图库、设备库照常显示（排在 lib_hide.js 之后） */ if (window.NEX_LIBHIDE) window.NEX_LIBHIDE.shouldHide = function () { return false; };
