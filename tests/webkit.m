// Run the real Safari bundle in an isolated Apple WebKit extension controller.
#import <WebKit/WebKit.h>
#import <AppKit/AppKit.h>

static WKWebExtensionController *controller;
static WKWebView *page, *popup;
static void check(NSString *expression, void (^next)(void), int attempts) {
    [page evaluateJavaScript:expression completionHandler:^(id result, NSError *error) {
        if ([result boolValue]) { next(); return; }
        if (!attempts) { NSLog(@"Failed %@ %@", expression, error); exit(1); }
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 100 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
            check(expression, next, attempts - 1);
        });
    }];
}

int main(int argc, const char **argv) {
    @autoreleasepool {
        [NSApplication sharedApplication];
        NSURL *folder = [NSURL fileURLWithPath:@(argv[2]) isDirectory:YES];
        NSURL *url = [NSURL URLWithString:@(argv[1])];
        controller = [[WKWebExtensionController alloc] initWithConfiguration:
            WKWebExtensionControllerConfiguration.nonPersistentConfiguration];
        [WKWebExtension extensionWithResourceBaseURL:folder completionHandler:^(WKWebExtension *ext, NSError *error) {
            if (!ext || ext.errors.count) { NSLog(@"Manifest %@ %@", error, ext.errors); exit(1); }
            WKWebExtensionContext *context = [WKWebExtensionContext contextForExtension:ext];
            [context setPermissionStatus:WKWebExtensionContextPermissionStatusGrantedExplicitly forPermission:WKWebExtensionPermissionStorage];
            [context setPermissionStatus:WKWebExtensionContextPermissionStatusGrantedExplicitly forURL:url];
            if (![controller loadExtensionContext:context error:&error]) { NSLog(@"%@",error); exit(1); }
            WKWebViewConfiguration *config = [WKWebViewConfiguration new];
            config.webExtensionController = controller;
            page = [[WKWebView alloc] initWithFrame:NSMakeRect(0,0,800,600) configuration:config];
            [page loadRequest:[NSURLRequest requestWithURL:url]];
            check(@"document.body && getComputedStyle(document.body).backgroundColor==='rgb(0, 0, 0)' && getComputedStyle(document.body).color==='rgb(255, 255, 255)'", ^{
                NSLog(@"Apple WebKit: extension applied black background and white text");
                popup = [[WKWebView alloc] initWithFrame:NSMakeRect(0,0,360,500) configuration:context.webViewConfiguration];
                [popup loadRequest:[NSURLRequest requestWithURL:[context.baseURL URLByAppendingPathComponent:@"popup.html"]]];
                dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{
                    [popup evaluateJavaScript:@"document.querySelector('#grayscaleVideos').click()" completionHandler:^(id value, NSError *err) {
                        if (err) { NSLog(@"%@",err); exit(1); }
                        check(@"getComputedStyle(document.querySelector('video')).filter.includes('grayscale')", ^{
                            NSLog(@"Apple WebKit: popup video switch applied");
                            exit(0);
                        }, 60);
                    }];
                });
            }, 80);
        }];
        [NSApp run];
    }
}
