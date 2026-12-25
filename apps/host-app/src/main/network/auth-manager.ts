/**
 * @file 主进程统一凭证与 401 单飞刷新管理器（AuthManager）
 * @description 集中托管访问凭证（accessToken / refreshToken），插件渲染进程无法直接读取敏感令牌；
 *              当多路并发请求同时触发 401 时，通过单飞锁（inflightRefresh）合并为单次刷新并广播失效事件。
 */

export type TokenRefreshHandler = (
  refreshToken: string | null
) => Promise<{ accessToken: string; refreshToken?: string } | null>;

export type AuthExpiredListener = () => void;

export class AuthManager {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private refreshHandler: TokenRefreshHandler | null = null;
  private inflightRefresh: Promise<string | null> | null = null;
  private expiredListeners = new Set<AuthExpiredListener>();

  /** 写入最新访问令牌与可选刷新令牌 */
  public setTokens(accessToken: string | null, refreshToken?: string | null) {
    this.accessToken = accessToken;
    if (refreshToken !== undefined) {
      this.refreshToken = refreshToken;
    }
  }

  /** 读取当前访问令牌（仅主进程内部调用） */
  public getAccessToken(): string | null {
    return this.accessToken;
  }

  /** 清空全部内存凭证 */
  public clearTokens() {
    this.accessToken = null;
    this.refreshToken = null;
  }

  /** 注入业务侧 401 刷新处理器 */
  public setRefreshHandler(handler: TokenRefreshHandler | null) {
    this.refreshHandler = handler;
  }

  /** 订阅全局登录态彻底失效事件（供基座弹出唯一重新登录入口） */
  public onAuthExpired(listener: AuthExpiredListener): () => void {
    this.expiredListeners.add(listener);
    return () => {
      this.expiredListeners.delete(listener);
    };
  }

  /**
   * 401 单飞刷新锁：
   * - 多个并发请求在同一失效窗口内调用此方法，仅触发一次 refreshHandler；
   * - 刷新成功时更新 accessToken 并返回新令牌供上层重放；
   * - 未配置刷新器或刷新失败时清空凭证并触发一次 onAuthExpired 通知。
   */
  public async refreshAccessToken(): Promise<string | null> {
    if (!this.refreshHandler) {
      this.clearTokens();
      this.notifyExpired();
      return null;
    }

    if (!this.inflightRefresh) {
      const handler = this.refreshHandler;
      const currentRefreshToken = this.refreshToken;
      this.inflightRefresh = (async () => {
        try {
          const result = await handler(currentRefreshToken);
          if (result && result.accessToken) {
            this.accessToken = result.accessToken;
            if (result.refreshToken !== undefined) {
              this.refreshToken = result.refreshToken;
            }
            return result.accessToken;
          }
          this.clearTokens();
          this.notifyExpired();
          return null;
        } catch {
          this.clearTokens();
          this.notifyExpired();
          return null;
        } finally {
          this.inflightRefresh = null;
        }
      })();
    }

    return this.inflightRefresh;
  }

  private notifyExpired() {
    for (const listener of this.expiredListeners) {
      listener();
    }
  }
}
