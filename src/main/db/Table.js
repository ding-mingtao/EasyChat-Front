const add_tables = [
    "create table if not exists chat_message(" +
    "  user_id varchar not null," +
    "  message_id bigint not null default null," +
    "  session_id varchar," +
    "  message_type integer," +
    "  message_content varchar," +
    "  contact_type integer," +
    "  send_user_id varchar," +
    "  send_user_nick_name varchar," +
    "  send_time bigint," +
    "  status integer," +
    "  file_size bigint," +
    "  file_name varchar," +
    "  file_path varchar," +
    "  file_type integer," +
    "  primary key(user_id, message_id)" +
    ");",
    "create table if not exists chat_session_user(" +
    "  user_id varchar not null default 0," +
    "  contact_id varchar(11) not null," +
    "  contact_type integer," +
    "  session_id varchar(11)," +
    "  status integer default 1," +
    "  contact_name varchar(20)," +
    "  last_message varchar(500)," +
    "  last_receive_time bigint," +
    "  no_read_count integer default 0," +
    "  member_count integer," +
    "  top_type integer default 0," +
    "  primary key (user_id, contact_id)" +
    ");",
    "create table if not exists user_setting (" +
    "  user_id varchar not null," +
    "  email varchar not null," +
    "  sys_setting varchar," +
    "  contact_no_read integer," +
    "  server_port integer," +
    "  primary key (user_id)" +
    ");"
];

// 表结构修改语句数组，当前元素为注释示例，可取消注释或补充实际语句
const alter_tables = [
    /* {
        tableName: "user_setting",
        filed: "email",
        sql: "alter table user_setting add column email varchar"
    } */
];

// 索引创建语句数组，用于在 chat_message 表的 session_id 字段上创建索引
const add_index = [
    "create index if not exists idx_session_id" +
    " on chat_message(" +
    " session_id asc" +
    ");"
];

// 导出相关常量，供其他模块使用
export {
    add_tables,  // 需确保 add_tables 已在其他地方定义，当前代码未展示其完整内容
    add_index,
    alter_tables
};