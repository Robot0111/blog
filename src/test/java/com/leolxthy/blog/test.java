package com.leolxthy.blog;
//import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
//
//import java.sql.Connection;
//import java.sql.DriverManager;
//import java.sql.SQLException;
//
//public class test {
//    public static void main(String[] args) throws SQLException {
//        BCryptPasswordEncoder bCryptPasswordEncoder = new BCryptPasswordEncoder();
//       System.out.println(bCryptPasswordEncoder.encode("123456"));
//        System.out.println(bCryptPasswordEncoder.matches("123456","$2a$10$N8c9wrXnx83azSJP4ijpnuYL1sYOuY56fy1Nf8ZV9JtqdHTkEDP5i"));
//
//        Connection conn = DriverManager.getConnection(
//                "jdbc:oracle:thin:@//192.168.1.20:1521/ORCLPDB",
//                "scott",
//                "tiger"
//        );
//        System.out.println("Connected!");
//        conn.close();
//    }
//}
